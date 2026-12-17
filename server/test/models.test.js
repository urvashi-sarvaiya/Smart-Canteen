import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import {
  Announcement, CanteenSettings, Cart, Category, Complaint, Counter,
  FoodItem, Order, Review, User, Wishlist,
} from '../src/models/index.js';

let database;
let connectDatabase;

before(async () => {
  database = await MongoMemoryServer.create();
  // Set the test URI before the server reads its configuration.
  process.env.MONGODB_URI = database.getUri('smart_canteen_test');
  ({ connectDatabase } = await import('../src/config/database.js'));
  await connectDatabase();
});

after(async () => {
  await mongoose.disconnect();
  await database?.stop();
});

const duplicate = { code: 11000 };
const invalid = { name: 'ValidationError' };

function customerData(id) {
  return {
    name: 'Asha', email: `${id}@college.example`, customerType: 'Student',
    passwordHash: 'test-hash', collegeId: id,
  };
}

async function fixture(id) {
  const customer = await User.create(customerData(id));
  const category = await Category.create({ name: id });
  const food = await FoodItem.create({
    name: 'Dosa', category: category._id, foodType: 'Veg', pricePaise: 4050,
    stockQuantity: 50, preparationTimeMinutes: 10, allergens: ['Milk'],
  });
  const orderData = {
    customer: customer._id, items: [{ foodItem: food._id, quantity: 2 }],
    orderSource: 'Website', paymentMethod: 'UPI',
  };
  return { customer, category, food, orderData };
}

test('order tokens survive concurrent creation, deletion and reconnection', async () => {
  const { orderData } = await fixture('tokens');
  const previousSequence = (await Counter.findById('orderToken'))?.sequence ?? 0;
  const orders = await Promise.all(Array.from({ length: 24 }, () =>
    Order.create({ ...orderData, token: 999 })));
  const tokens = orders.map((order) => order.token).sort((a, b) => a - b);
  assert.deepEqual(tokens, Array.from({ length: 24 }, (_, index) => previousSequence + index + 1));
  const lastToken = tokens.at(-1);
  assert.equal((await Counter.findById('orderToken')).sequence, lastToken);
  await Order.deleteOne({ token: lastToken });
  await mongoose.disconnect();
  await connectDatabase();
  const next = await Order.create({ ...orderData, orderSource: 'QR', paymentMethod: 'Cash' });
  assert.equal(next.token, lastToken + 1);
  await assert.rejects(Order.insertMany([orderData]), /Order.create/);
  await assert.rejects(Order.updateOne({}, orderData, { upsert: true }), /Order.create/);
});

test('user credentials, optional Google identity and normalized unique fields', async () => {
  const input = customerData('account');
  const user = await User.create(input);
  assert.equal(user.role, 'Customer');
  assert.equal(user.sessionVersion, 0);
  assert.equal((await User.findById(user._id)).passwordHash, undefined);
  await assert.rejects(User.create({ ...input, email: 'other@college.example', collegeId: 'ACCOUNT' }), duplicate);
  await assert.rejects(User.create({ ...input, email: input.email.toUpperCase(), collegeId: 'new' }), duplicate);
  await assert.rejects(User.create({ ...input, passwordHash: undefined }), invalid);
  const admin = { role: 'Admin', name: 'Admin', email: 'admin@college.example', google: { sub: 'uid' } };
  await User.create(admin);
  await assert.rejects(User.create({ ...admin, email: 'second@college.example' }), duplicate);
});

test('category names and active menu names are unique, and quantities are integers', async () => {
  const { category, food } = await fixture('menu');
  await assert.rejects(Category.create({ name: ' MENU ' }), duplicate);
  const item = { name: 'dosa', category: category._id, foodType: 'Veg', pricePaise: 4050 };
  await assert.rejects(FoodItem.create(item), duplicate);
  await assert.rejects(FoodItem.create({ ...item, stockQuantity: 1.5 }), invalid);
  await assert.rejects(FoodItem.create({ ...item, pricePaise: -1 }), invalid);
  await assert.rejects(FoodItem.updateOne({ _id: food._id }, { stockQuantity: -1 }), invalid);
  await food.updateOne({ isDeleted: true });
  const replacement = await FoodItem.create(item);
  assert.equal((await replacement.populate('category')).category.name, 'menu');
});

test('one cart and wishlist per customer with distinct food references', async () => {
  const { food, orderData } = await fixture('lists');
  const { customer, items } = orderData;
  const cart = await Cart.create({ customer, items });
  await assert.rejects(Cart.create({ customer }), duplicate);
  cart.items[0].quantity = 0;
  await assert.rejects(cart.validate(), invalid);
  cart.items[0].quantity = 1;
  cart.items.push(items[0]);
  await assert.rejects(cart.validate(), invalid);
  const list = await Wishlist.create({ customer, foodItems: [food._id] });
  await assert.rejects(Wishlist.create({ customer }), duplicate);
  list.foodItems.push(food._id);
  await assert.rejects(list.validate(), invalid);
});

test('the original receipt survives menu and customer edits and status changes', async () => {
  const { customer, food, orderData } = await fixture('history');
  const order = await Order.create({
    ...orderData, totalAmountPaise: 1, customerDetails: { name: 'Override' },
  });
  await food.updateOne({ name: 'New name', pricePaise: 5500, isAvailable: false, isDeleted: true });
  await customer.updateOne({ name: 'New customer name' });
  order.orderStatus = 'Ready';
  order.paymentStatus = 'Paid';
  await order.save();
  const saved = await Order.findById(order._id);
  assert.equal(saved.orderStatus, 'Ready');
  assert.equal(saved.customerDetails.name, 'Asha');
  assert.equal(saved.items[0].name, 'Dosa');
  assert.equal(saved.items[0].unitPricePaise, 4050);
  assert.equal(saved.totalAmountPaise, 8100);
  assert.ok(saved.createdAt && saved.updatedAt);
  saved.items[0].quantity = 5;
  await assert.rejects(saved.save(), /snapshots/);
  await assert.rejects(Order.updateOne({ _id: order._id }, { 'items.0.name': 'Edit' }), /snapshots/);
  await assert.rejects(Order.updateOne({ _id: order._id }, { orderStatus: 'Unknown' }), invalid);
  await assert.rejects(Order.create(orderData), invalid);
  await assert.rejects(Order.create({ ...orderData, items: [] }), invalid);
});

test('reviews reference purchases and complaints can resolve an optional token', async () => {
  const { customer, food, orderData } = await fixture('feedback');
  const order = await Order.create(orderData);
  const review = {
    customer: customer._id, foodItem: food._id, order: order._id,
    rating: 5, writtenReview: 'Very good',
  };
  await Review.create(review);
  await assert.rejects(Review.create(review), duplicate);
  const another = await User.create(customerData('another'));
  await assert.rejects(Review.create({ ...review, customer: another._id }), invalid);
  await assert.rejects(Review.create({ ...review, foodItem: new mongoose.Types.ObjectId() }), invalid);
  for (const rating of [0, 2.5, 6]) {
    await assert.rejects(Review.create({ ...review, rating }), invalid);
  }
  const data = { customer: customer._id, subject: 'Wait', description: 'Long queue' };
  await Complaint.create(data);
  await assert.rejects(Complaint.create({
    ...data, customer: another._id, orderToken: order.token,
  }), invalid);
  const linked = await Complaint.create({ ...data, orderToken: order.token });
  await linked.populate('order');
  assert.ok(linked.order._id.equals(order._id));
});

test('announcements default to drafts and the weekly schedule validates local dates and times', async () => {
  const announcement = await Announcement.create({ title: 'Holiday', content: 'Closed on Friday' });
  assert.equal(announcement.isPublished, false);
  const settings = await CanteenSettings.create({
    weeklyHours: { monday: { opensAt: '08:00', closesAt: '16:00' } },
    holidays: ['2028-02-29'],
  });
  assert.equal(settings.weeklyHours.sunday, null);
  await assert.rejects(CanteenSettings.create({}), duplicate);
  settings.holidays.push('2027-02-29');
  await assert.rejects(settings.validate(), invalid);
  settings.holidays = [];
  settings.weeklyHours.monday.closesAt = '07:00';
  await assert.rejects(settings.validate(), invalid);
});
