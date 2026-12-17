import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import bcrypt from 'bcrypt';
import sharp from 'sharp';
import QRCode from 'qrcode';
import { User, FoodItem, Category, CanteenSettings, Order } from '../src/models/index.js';
import { days, localTime, opening } from '../src/services/canteen.js';

let db, server, url, buyer, other, admin, food, category;
const secret = randomBytes(32).toString('hex');
async function send(cookie, path, method = 'GET', body, status = 200) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  const form = body instanceof FormData;
  if (body && !form) headers['Content-Type'] = 'application/json';
  const response = await fetch(url + path, {
    method,
    headers,
    body: form ? body : JSON.stringify(body),
  });
  assert.equal(response.status, status, method + ' ' + path);
  if (path === '/auth/login') return response.headers.get('set-cookie').split(';')[0];
  if (status === 204) return;
  if (path.endsWith('.png')) return response.arrayBuffer();
  if (path.includes('.csv')) return response.text();
  return response.json();
}
before(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    MONGODB_URI: db.getUri('canteen_test'),
    NODE_ENV: 'development',
    CLIENT_ORIGIN: 'http://localhost:5173',
    JWT_SECRET: secret,
    CLOUDINARY_CLOUD_NAME: '',
    GOOGLE_CLIENT_ID: '',
  });
  const { connectDatabase } = await import('../src/config/database.js');
  await connectDatabase();
  const { app } = await import('../src/app.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port + '/api';
  const passwordHash = await bcrypt.hash(secret, 10);
  async function account(name, role = 'Customer') {
    const email = name + '@test.example';
    await User.create({
      name,
      email,
      role,
      passwordHash,
      customerType: 'Student',
      collegeId: name,
      phoneNumber: '+12025550100',
    });
    return send(null, '/auth/login', 'POST', { email, password: secret });
  }
  buyer = await account('Buyer');
  other = await account('Other');
  admin = await account('Manager', 'Admin');
  category = await Category.create({ name: 'Snacks' });
  food = await FoodItem.create({
    name: 'Toast',
    category: category.id,
    foodType: 'Veg',
    stockQuantity: 90,
    pricePaise: 3550,
    preparationTimeMinutes: 6,
  });
  await CanteenSettings.create({
    weeklyHours: Object.fromEntries(days.map((day) => [day, { opensAt: '00:00', closesAt: '23:59' }])),
  });
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});

const put = (quantity, who = buyer) => send(who, '/customer/cart/' + food.id, 'PUT', { quantity });
const checkout = (key) => ({
  key,
  name: 'Pickup name',
  phoneNumber: '+12025550103',
  orderSource: 'QR',
  paymentMethod: 'Cash',
  notes: 'No chilli',
});
const move = (order, status, code = 200) =>
  send(admin, '/admin/orders/' + order._id + '/status', 'PATCH', { status }, code);
const pay = (order, code = 200) =>
  send(admin, '/admin/orders/' + order._id + '/payment', 'PATCH', { method: 'UPI' }, code);

test('public menu, QR, profile, wishlist and roles', async () => {
  assert.equal((await send(null, '/menu')).items.length, 1);
  const qr = Buffer.from(await send(null, '/menu-qr.png'));
  const expected = await QRCode.toBuffer('http://localhost:5173/menu?source=qr', {
    width: 640,
    margin: 4,
    errorCorrectionLevel: 'M',
  });
  assert.ok(qr.equals(expected));
  await send(null, '/customer/cart', 'GET', undefined, 401);
  await send(buyer, '/admin/food', 'GET', undefined, 403);
  await send(admin, '/customer/cart', 'GET', undefined, 403);
  const profile = { name: 'New buyer', phoneNumber: '+12025550104' };
  await send(buyer, '/customer/profile', 'PATCH', { ...profile, email: 'test@example.org' }, 400);
  assert.equal((await send(buyer, '/customer/profile', 'PATCH', profile)).name, profile.name);
  await send(buyer, '/customer/wishlist/' + food.id, 'PUT', { saved: true });
  assert.deepEqual(await send(buyer, '/customer/wishlist'), [food.id]);
  assert.deepEqual(await send(other, '/customer/wishlist'), []);
});
test('operating hours use IST, block holidays and validate times', async () => {
  const monday = new Date('2026-12-13T18:35:00Z');
  assert.deepEqual(localTime(monday), { day: 'monday', date: '2026-12-14', time: '00:05' });
  const settings = await CanteenSettings.findById('canteen');
  const original = settings.weeklyHours.monday.toObject();
  settings.weeklyHours.monday = { opensAt: '08:30', closesAt: '15:00' };
  await settings.save();
  assert.equal((await opening(null, monday)).open, false);
  settings.weeklyHours.monday = original;
  settings.holidays = [localTime().date];
  await settings.save();
  const cart = await put(2);
  assert.equal(cart.open, false);
  assert.equal(cart.canteen.holiday, true);
  assert.equal(cart.canteen.timeZone, 'Asia/Kolkata');
  assert.equal((await send(null, '/menu')).canteen.open, cart.open);
  await send(buyer, '/customer/orders', 'POST', checkout(cart.key), 409);
  settings.holidays = [];
  await settings.save();
  const reopened = await send(buyer, '/customer/cart');
  assert.equal(reopened.open, (await send(null, '/menu')).canteen.open);
  assert.equal(reopened.key, cart.key);
});
test('checkout rejects stale prices, inactive categories and unavailable items, retaining the cart', async () => {
  const old = await put(12);
  assert.equal(old.totalPaise, 42600);
  await food.updateOne({ pricePaise: 4000 });
  await send(buyer, '/customer/orders', 'POST', checkout(old.key), 409);
  const cart = await put(2);
  await send(buyer, '/customer/orders', 'POST', { ...checkout(cart.key), totalAmountPaise: 1 }, 400);
  await category.updateOne({ isActive: false });
  assert.equal((await send(null, '/menu')).items.length, 0);
  await send(buyer, '/customer/orders', 'POST', checkout(cart.key), 409);
  await category.updateOne({ isActive: true });
  await food.updateOne({ stockQuantity: 0 });
  assert.equal((await send(buyer, '/customer/cart')).items[0].available, false);
  await send(buyer, '/customer/orders', 'POST', checkout(cart.key), 409);
  await food.updateOne({ stockQuantity: 90 });
  assert.equal((await put(0)).items.length, 0);
});
test('parallel checkout creates one receipt, clears the cart once and supports safe tracking', async () => {
  const cart = await put(2);
  const create = () =>
    fetch(url + '/customer/orders', {
      method: 'POST',
      headers: { Cookie: buyer, 'Content-Type': 'application/json' },
      body: JSON.stringify(checkout(cart.key)),
    });
  const responses = await Promise.all([create(), create()]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201]);
  const order = await responses[0].json();
  assert.equal(await Order.countDocuments(), 1);
  assert.equal(order.customerDetails.name, 'Pickup name');
  assert.equal(order.totalAmountPaise, 8000);
  assert.equal(order.orderSource, 'QR');
  assert.equal((await send(buyer, '/customer/cart')).items.length, 0);
  assert.equal((await FoodItem.findById(food.id)).stockQuantity, 90);
  const track = { token: order.token, pickupCode: order.pickupCode };
  await send(null, '/track', 'POST', { ...track, pickupCode: '000000' }, 404);
  const data = await send(null, '/track', 'POST', track);
  assert.deepEqual(Object.keys(data).sort(), ['orderStatus', 'token', 'waitMinutes']);
  assert.ok(data.waitMinutes > 0);
  await send(other, '/customer/orders/' + order._id, 'GET', undefined, 404);
  await send(other, '/customer/orders/' + order._id + '/cancel', 'POST', {}, 404);
  await send(buyer, '/customer/orders/' + order._id + '/cancel', 'POST', {});
});
test('FIFO, lifecycle, payment, notifications, review ownership, reports and support', async () => {
  const order = await send(buyer, '/customer/orders', 'POST', checkout((await put(1)).key), 201);
  const second = await send(other, '/customer/orders', 'POST', checkout((await put(1, other)).key), 201);
  assert.ok(second.waitMinutes > order.waitMinutes);
  await move(second, 'Accepted', 409);
  await move(second, 'Rejected');
  await move(order, 'Ready', 409);
  await pay(order, 409);
  const review = { order: order._id, foodItem: food.id, rating: 4, writtenReview: 'Good' };
  await send(buyer, '/customer/reviews', 'POST', review, 403);
  await move(order, 'Accepted');
  await move(order, 'Preparing');
  await send(buyer, '/customer/orders/' + order._id + '/cancel', 'POST', {}, 409);
  await move(order, 'Ready');
  await move(order, 'Collected', 409);
  await pay(order);
  await pay(order, 409);
  await move(order, 'Collected');
  await move(order, 'Completed');
  const feed = '/customer/notifications';
  await send(null, feed, 'GET', undefined, 401);
  await send(admin, feed, 'GET', undefined, 403);
  await send(null, '/customer/events', 'GET', undefined, 401);
  await send(admin, '/customer/events', 'GET', undefined, 403);
  const entries = await send(buyer, feed);
  assert.deepEqual(
    entries.map((e) => e.status),
    ['Completed', 'Collected', 'Ready', 'Preparing', 'Accepted', 'Pending', 'Cancelled', 'Pending'],
  );
  assert.deepEqual(
    (await send(other, feed)).map((e) => e.status),
    ['Rejected', 'Pending'],
  );
  assert.equal(entries[0].orderId, order._id);
  assert.equal(entries[0].token, order.token);
  assert.deepEqual(Object.keys(entries[0]).sort(), [
    'createdAt',
    'id',
    'orderId',
    'read',
    'status',
    'token',
  ]);
  const mark = { ids: [entries[0].id] };
  await send(other, feed + '/read', 'PATCH', mark, 204);
  assert.ok((await send(buyer, feed)).every((e) => !e.read));
  await send(buyer, feed + '/read', 'PATCH', mark, 204);
  assert.deepEqual(
    (await send(buyer, feed)).filter((e) => e.read).map((e) => e.id),
    mark.ids,
  );
  await send(other, '/customer/reviews', 'POST', review, 403);
  const created = await send(buyer, '/customer/reviews', 'POST', review, 201);
  const path = '/customer/reviews/' + created._id;
  await send(other, path, 'DELETE', undefined, 404);
  await send(buyer, path, 'PATCH', { rating: 5, writtenReview: 'Great' });
  const menu = await send(null, '/menu');
  assert.equal(menu.items[0].rating, 5);
  assert.equal(menu.items[0].sold, 1);
  await send(buyer, path, 'DELETE', undefined, 204);
  await send(
    buyer,
    '/customer/complaints',
    'POST',
    { subject: 'Help', description: 'Pickup time', orderToken: order.token },
    201,
  );
  assert.equal((await send(admin, '/admin/complaints')).length, 1);
  const [complaint] = await send(buyer, '/customer/complaints');
  assert.equal(complaint.subject, 'Help');
  assert.deepEqual(await send(other, '/customer/complaints'), []);
  const resolve = '/admin/complaints/' + complaint._id + '/resolve';
  await send(buyer, resolve, 'PATCH', {}, 403);
  await send(admin, resolve, 'PATCH', { resolvedAt: 'invalid' }, 400);
  const result = await send(admin, resolve, 'PATCH', {});
  assert.ok(Date.parse(result.resolvedAt));
  await send(admin, resolve, 'PATCH', {}, 409);
  assert.equal((await send(buyer, '/customer/complaints'))[0].resolvedAt, result.resolvedAt);
  const date = localTime().date;
  const params = '?from=' + date + '&to=' + date;
  const report = await send(admin, '/admin/reports' + params);
  assert.equal(report.totals.revenue, 4000);
  assert.equal(report.totals.UPI, 4000);
  assert.match(await send(admin, '/admin/reports.csv' + params), /Toast/);
  assert.ok((await send(admin, '/admin/orders?status=Completed&search=Pickup&source=QR')).length);
});
test('orders saved before notifications receive future updates without changing snapshots', async () => {
  const original = await send(buyer, '/customer/orders', 'POST', checkout((await put(1)).key), 201);
  await Order.collection.updateOne({ token: original.token }, { $unset: { notifications: 1 } });
  await move(original, 'Accepted');
  const feed = await send(buyer, '/customer/notifications');
  assert.equal(feed[0].orderId, original._id);
  assert.equal(feed[0].status, 'Accepted');
  await send(buyer, '/customer/notifications/read', 'PATCH', { ids: [feed[0].id] }, 204);
  const updated = await send(buyer, '/customer/orders/' + original._id + '/cancel', 'POST', {});
  assert.deepEqual(updated.items, original.items);
  assert.deepEqual(updated.customerDetails, original.customerDetails);
  const recent = (await send(buyer, '/customer/notifications')).filter(
    (e) => e.orderId === original._id,
  );
  assert.deepEqual(
    recent.map((e) => [e.status, e.read]),
    [
      ['Cancelled', false],
      ['Accepted', true],
    ],
  );
});
test('Admin catalogue, announcements and restoration preserve archived item references', async () => {
  await send(admin, '/admin/categories/' + category.id, 'DELETE', undefined, 409);
  const path = '/admin/food/' + food.id;
  await send(admin, path + '/archive', 'PATCH', { isDeleted: true });
  assert.equal((await send(null, '/menu')).items.length, 0);
  await send(admin, path + '/archive', 'PATCH', { isDeleted: false });
  const body = {
    title: 'Update',
    content: 'Counter details',
    isPublished: true,
    startsAt: new Date(Date.now() + 86400000).toISOString(),
  };
  const notice = await send(admin, '/admin/announcements', 'POST', body, 201);
  assert.equal((await send(null, '/menu')).announcements.length, 0);
  await send(admin, '/admin/announcements/' + notice._id, 'PUT', { ...body, startsAt: null });
  assert.equal((await send(null, '/menu')).announcements.length, 1);
  await send(admin, '/admin/announcements/' + notice._id, 'DELETE', undefined, 204);
});

test('food photo mutations are Admin-only and reject invalid, oversized and mislabeled photos', async () => {
  const path = '/admin/food/' + food.id + '/image';
  const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: 'red' } })
    .png()
    .toBuffer();
  function form(buffer, type = 'image/png') {
    const data = new FormData();
    data.append('image', new Blob([buffer], { type }), 'photo.png');
    return data;
  }
  for (const [cookie, status] of [
    [null, 401],
    [buyer, 403],
  ]) {
    await send(cookie, path, 'POST', form(png), status);
    await send(cookie, path, 'DELETE', undefined, status);
  }
  for (const bad of [
    form('invalid'),
    form(png, 'image/jpeg'),
    form(png, 'image/svg+xml'),
    form(Buffer.alloc(5 * 1024 * 1024 + 1)),
    new FormData(),
  ]) {
    await send(admin, path, 'POST', bad, 400);
  }
  assert.equal((await FoodItem.findById(food.id)).image, undefined);
});

test('create, edit, photograph, archive and reassign menu items safely', async () => {
  const group = await send(admin, '/admin/categories', 'POST', { name: 'Lunch', isActive: true }, 201);
  const recipe = {
    name: 'Rice bowl',
    description: 'Fresh rice',
    category: group._id,
    pricePaise: 4500,
    stockQuantity: 15,
    foodType: 'Veg',
    isAvailable: true,
    preparationTimeMinutes: 7,
    ingredients: ['Rice'],
    allergens: [],
    nutrition: { caloriesKcal: 150 },
  };
  const item = await send(admin, '/admin/food', 'POST', recipe, 201);
  const path = '/admin/food/' + item._id;
  const upload = async (color) => {
    const buffer = await sharp({ create: { width: 40, height: 40, channels: 3, background: color } })
      .png()
      .toBuffer();
    const data = new FormData();
    data.append('image', new Blob([buffer], { type: 'image/png' }), 'dish.png');
    return send(admin, path + '/image', 'POST', data);
  };
  const first = await upload('orange');
  const stored = await FoodItem.findById(item._id);
  assert.equal(stored.image, first.image);
  assert.ok(stored.imageKey);
  const publicItem = (await send(null, '/menu')).items.find((i) => i._id === item._id);
  assert.equal(publicItem.image, first.image);
  assert.equal(publicItem.imageKey, undefined);
  const photo = await fetch(url.replace(/\/api$/, '') + first.image);
  assert.equal(photo.headers.get('content-type'), 'image/webp');
  const next = await upload('green');
  assert.notEqual(first.image, next.image);
  assert.equal((await send(admin, path + '/image', 'DELETE')).image, undefined);
  await send(admin, path + '/archive', 'PATCH', { isDeleted: true });
  await send(admin, '/admin/categories/' + group._id, 'DELETE', undefined, 409);
  await send(admin, path, 'PUT', { ...recipe, category: category.id, name: 'Rice bowl special' });
  await send(admin, '/admin/categories/' + group._id, 'DELETE', undefined, 204);
});

test('IST schedule and contact updates persist, invalid hours are rejected', async () => {
  const current = await send(admin, '/admin/settings');
  const body = {
    weeklyHours: current.weeklyHours,
    holidays: ['2030-01-01'],
    pickupLocation: 'College counter',
    supportPhone: '+12025550100',
    supportEmail: 'support@college.example',
  };
  await send(admin, '/admin/settings', 'PUT', body);
  assert.equal((await send(null, '/menu')).canteen.settings.pickupLocation, body.pickupLocation);
  body.weeklyHours.monday = { opensAt: '12:00', closesAt: '10:00' };
  await send(admin, '/admin/settings', 'PUT', body, 400);
});

test('expired login redirects account access to authentication', async (t) => {
  const realNow = Date.now();
  t.mock.method(Date, 'now', () => realNow + 9 * 3600000);
  await send(buyer, '/customer/cart', 'GET', undefined, 401);
});

test('FIFO at each stage, elapsed preparation, Cash, unpaid balances and mixed CSV totals', async () => {
  const before = await send(admin, '/admin/reports');
  const first = await send(
    buyer,
    '/customer/orders',
    'POST',
    {
      ...checkout((await put(1)).key),
      orderSource: 'Website',
    },
    201,
  );
  const second = await send(other, '/customer/orders', 'POST', checkout((await put(3, other)).key), 201);
  assert.equal(second.token, first.token + 1);
  assert.equal(first.waitMinutes, 6);
  assert.equal(second.waitMinutes, 13);
  await move(first, 'Accepted');
  await move(second, 'Accepted');
  await move(second, 'Preparing', 409);
  await move(first, 'Preparing');
  await move(second, 'Preparing');
  await move(second, 'Ready', 409);
  await Order.updateOne({ token: first.token }, { stageStartedAt: new Date(Date.now() - 120000) });
  assert.equal((await send(admin, '/admin/orders/' + first._id)).waitMinutes, 4);
  assert.equal((await send(other, '/customer/orders/' + second._id)).waitMinutes, 11);
  await move(first, 'Ready');
  assert.equal((await send(other, '/customer/orders/' + second._id)).waitMinutes, 7);
  const receipt = await send(admin, '/admin/orders/' + first._id + '/payment', 'PATCH', {
    method: 'Cash',
  });
  assert.equal(receipt.paymentStatus, 'Paid');
  assert.ok(receipt.paidAt);
  await pay(first, 409);
  await move(first, 'Collected');
  await move(first, 'Completed');
  await send(buyer, '/customer/orders/' + first._id + '/cancel', 'POST', {}, 409);
  const { totals } = await send(admin, '/admin/reports');
  assert.equal(totals.paid, before.totals.paid + 1);
  assert.equal(totals.unpaid, before.totals.unpaid + 1);
  assert.equal(totals.unpaidTotal, before.totals.unpaidTotal + 12000);
  assert.equal(totals.revenue, before.totals.revenue + 4000);
  assert.equal(totals.Cash, before.totals.Cash + 4000);
  assert.equal(totals.UPI, before.totals.UPI);
  assert.equal(totals.revenue, totals.Cash + totals.UPI);
  assert.equal((await send(admin, '/admin/dashboard')).today.revenue, totals.revenue);
  const csv = await send(admin, '/admin/reports.csv');
  assert.match(csv, /"Completed","Cash","Paid","40.00"/);
  assert.match(csv, /"Preparing","Cash","Pending","120.00"/);
  assert.match(csv, /"Completed","UPI","Paid","40.00"/);
  await move(second, 'Ready');
  await pay(second);
  await move(second, 'Collected');
  await move(second, 'Completed');
});

test('role boundaries, order-linked complaints and invalid inputs return client errors', async () => {
  for (const path of [
    'dashboard',
    'orders',
    'customers',
    'reports',
    'reports.csv',
    'settings',
    'complaints',
  ]) {
    await send(null, '/admin/' + path, 'GET', undefined, 401);
    await send(buyer, '/admin/' + path, 'GET', undefined, 403);
  }
  await send(admin, '/admin/reports?from=2026-01-02&to=2026-01-01', 'GET', undefined, 400);
  await send(buyer, '/customer/cart/' + food.id, 'PUT', { quantity: 1.5 }, 400);
  await send(buyer, '/customer/cart/' + food.id, 'PUT', { quantity: 91 }, 409);
  const order = (await send(other, '/customer/orders'))[0];
  await send(
    buyer,
    '/customer/complaints',
    'POST',
    {
      subject: 'Pickup',
      description: 'Wrong order',
      orderToken: order.token,
    },
    400,
  );
  await send(
    other,
    '/customer/reviews',
    'POST',
    {
      order: order._id,
      foodItem: food.id,
      rating: 6,
      writtenReview: 'Excellent',
    },
    400,
  );
});

test('concurrent complaint resolutions record exactly one Admin decision', async () => {
  await send(other, '/customer/complaints', 'POST', {
    subject: 'Counter signage',
    description: 'The pickup sign is missing.',
  }, 201);
  const [row] = await send(other, '/customer/complaints');
  const resolve = () => fetch(url + '/admin/complaints/' + row._id + '/resolve', {
    method: 'PATCH',
    headers: { Cookie: admin, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const responses = await Promise.all([resolve(), resolve()]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  const success = await responses.find((r) => r.ok).json();
  assert.ok(Date.parse(success.resolvedAt));
  assert.equal((await send(other, '/customer/complaints'))[0].resolvedAt, success.resolvedAt);
});

test('daily sales and order filters use the same Kolkata midnight boundaries', async () => {
  // Fixed UTC fixtures in this suite's disposable replica set.
  const instants = [
    '2020-12-16T18:29:59.999Z',
    '2020-12-16T18:30:00.000Z',
    '2020-12-17T18:29:59.999Z',
    '2020-12-17T18:30:00.000Z',
  ];
  await Order.collection.insertMany(
    instants.map((instant, i) => ({
      token: 9100 + i,
      orderStatus: 'Completed',
      paymentStatus: 'Paid',
      paymentMethod: 'Cash',
      totalAmountPaise: 1000,
      createdAt: new Date(instant),
      items: [{ foodItem: food._id, name: food.name, quantity: 1, unitPricePaise: 1000 }],
    })),
  );
  const sales = await send(admin, '/admin/reports?from=2020-12-17&to=2020-12-17');
  assert.equal(sales.totals.revenue, 2000);
  assert.equal(sales.best[0].quantity, 2);
  assert.deepEqual(sales.orders.map((o) => o.createdAt).sort(), instants.slice(1, 3));
  const listed = await send(admin, '/admin/orders?date=2020-12-17');
  assert.deepEqual(
    listed.map((o) => o.token),
    [9102, 9101],
  );
});
