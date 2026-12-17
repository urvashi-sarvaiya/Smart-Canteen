import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { validate } from '../auth/validation.js';
import { Category, FoodItem, Order, Announcement, Complaint, Review, User } from '../models/index.js';
import { HttpError } from '../middleware/errors.js';
import { transition } from '../services/orders.js';
import { refreshOrders, refreshSchedule } from '../services/live.js';
import { opening, days, stages, dayRange, localTime, withWait } from '../services/canteen.js';
import { report, csv, bestSellers } from '../services/reports.js';
import { upload, saveImage, retireImage } from '../services/images.js';

// Mounted behind the existing Admin role guard.
export const management = Router();
async function lookup(Model, id) {
  const doc = await Model.findById(id);
  if (!doc) throw new HttpError(404, 'Record not found.');
  return doc;
}
const text = (max) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[a-f\d]{24}$/i);
const natural = z.number().int().nonnegative();
const nutrient = z.number().nonnegative().optional();
const food = z.strictObject({
  name: text(120),
  category: id,
  foodType: z.enum(['Veg', 'Non-Veg']),
  description: z.string().trim().max(2000),
  pricePaise: natural,
  stockQuantity: natural,
  preparationTimeMinutes: natural,
  isAvailable: z.boolean(),
  nutrition: z.strictObject({
    proteinGrams: nutrient,
    fatGrams: nutrient,
    caloriesKcal: nutrient,
    carbohydrateGrams: nutrient,
  }),
  ingredients: z.array(text(120)),
  allergens: z.array(text(120)),
});
const category = z.strictObject({ name: text(80), isActive: z.boolean() });
const announcement = z
  .strictObject({
    title: text(160),
    content: text(5000),
    isPublished: z.boolean(),
    startsAt: z.iso.datetime().nullish(),
    endsAt: z.iso.datetime().nullish(),
  })
  .refine((x) => !x.startsAt || !x.endsAt || Date.parse(x.startsAt) < Date.parse(x.endsAt));

management.get('/dashboard', async (_req, res) => {
  const { date } = localTime();
  const range = dayRange(date, date);
  const [counts, recent, payments, best] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$orderStatus', count: { $sum: 1 } } }]),
    Order.find().sort({ token: -1 }).limit(6).lean(),
    Order.aggregate([
      {
        $match: {
          paymentStatus: 'Paid',
          orderStatus: { $nin: ['Rejected', 'Cancelled'] },
          $or: [{ paidAt: range }, { paidAt: null, createdAt: range }],
        },
      },
      { $group: { _id: null, revenue: { $sum: '$totalAmountPaise' } } },
    ]),
    bestSellers({ orderStatus: 'Completed' }).limit(5),
  ]);
  res.json({
    counts: Object.fromEntries(counts.map((row) => [row._id, row.count])),
    recent,
    today: { revenue: payments[0]?.revenue ?? 0 },
    best,
  });
});

const orderQuery = z.strictObject({
  date: z.iso.date().optional(),
  source: z.enum(['QR', 'Website']).optional(),
  status: z.enum([...stages, 'Rejected', 'Cancelled']).optional(),
  search: text(120).optional(),
});
management.get('/orders', async (req, res) => {
  const { date, source, status, search } = orderQuery.parse(req.query);
  const filter = {};
  if (date) filter.createdAt = dayRange(date, date);
  if (status) filter.orderStatus = status;
  if (source) filter.orderSource = source;
  if (search) {
    const literal = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ 'customerDetails.name': new RegExp(literal, 'i') }];
    const token = search.match(/^#?(\d+)$/);
    if (token) filter.$or.push({ token: Number(token[1]) });
  }
  res.json(await Order.find(filter).sort({ token: -1 }).lean());
});
management.get('/orders/:id', async (req, res) =>
  res.json(await withWait(await lookup(Order, req.params.id))),
);
management.patch(
  '/orders/:id/status',
  validate(z.strictObject({ status: z.enum([...stages.slice(1), 'Rejected']) })),
  async (req, res) => {
    res.json(await transition(await lookup(Order, req.params.id), req.body.status));
  },
);
management.patch(
  '/orders/:id/payment',
  validate(z.strictObject({ method: z.enum(['Cash', 'UPI']) })),
  async (req, res) => {
    const order = await lookup(Order, req.params.id);
    if (order.orderStatus !== 'Ready' || order.paymentStatus !== 'Pending')
      throw new HttpError(409, 'Record payment once at pickup.');
    order.paymentStatus = 'Paid';
    order.paymentMethod = req.body.method;
    order.paidAt = new Date();
    await order.save();
    refreshOrders(order.customer);
    res.json(order);
  },
);
management.get('/reports', async (req, res) => res.json(await report(req.query)));
management.get('/reports.csv', async (req, res) => {
  const data = await report(req.query);
  res
    .attachment('sales-' + data.from + '-' + data.to + '.csv')
    .type('csv')
    .send(csv(data));
});
management.get('/customers', async (_req, res) => {
  res.json(
    await User.find({ role: 'Customer' })
      .select('name email phoneNumber collegeId customerType createdAt')
      .sort({ createdAt: -1 })
      .lean(),
  );
});
management.get('/complaints', async (_req, res) =>
  res.json(await Complaint.find().populate('customer', 'name email').sort({ createdAt: -1 }).lean()),
);
management.get('/reviews', async (_req, res) =>
  res.json(
    await Review.find()
      .populate('customer', 'name')
      .populate('foodItem', 'name')
      .sort({ createdAt: -1 })
      .lean(),
  ),
);
management.patch('/complaints/:id/resolve', validate(z.strictObject({})), async (req, res) => {
  const complaint = await Complaint.findOneAndUpdate(
    { _id: id.parse(req.params.id), resolvedAt: null },
    { $set: { resolvedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!complaint) throw new HttpError(409, 'Complaint missing or already resolved.');
  res.json({ resolvedAt: complaint.resolvedAt });
});
management.delete('/reviews/:id', async (req, res) => {
  await Review.findByIdAndDelete(req.params.id);
  res.sendStatus(204);
});

management.get('/settings', async (_req, res) => res.json((await opening()).settings));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hours = z.strictObject({ opensAt: time, closesAt: time }).nullable();
const settings = z.strictObject({
  weeklyHours: z.record(z.enum(days), hours),
  holidays: z.array(z.iso.date()),
  pickupLocation: text(150),
  supportEmail: z.union([z.email(), z.literal('')]),
  supportPhone: z.string().regex(/^(\+?[1-9]\d{7,14})?$/),
});
management.put('/settings', validate(settings), async (req, res) => {
  const current = (await opening()).settings;
  current.set(req.body);
  await current.save();
  refreshSchedule();
  res.json(current);
});

for (const [resource, Model, schema] of [
  ['categories', Category, category],
  ['announcements', Announcement, announcement],
]) {
  const path = '/' + resource;
  management.get(path, async (_req, res) => res.json(await Model.find().sort({ createdAt: -1 }).lean()));
  management.post(path, validate(schema), async (req, res) =>
    res.status(201).json(await Model.create(req.body)),
  );
  management.put(path + '/:id', validate(schema), async (req, res) => {
    const record = await lookup(Model, req.params.id);
    record.set(req.body);
    res.json(await record.save());
  });
  management.delete(path + '/:id', async (req, res) => {
    if (Model === Category) {
      await mongoose.connection.transaction(async (session) => {
        if (await FoodItem.exists({ category: req.params.id }).session(session)) {
          throw new HttpError(
            409,
            'Reassign all items, including archived food, or deactivate this category.',
          );
        }
        await Category.findByIdAndDelete(req.params.id, { session });
      });
    } else await Model.findByIdAndDelete(req.params.id);
    res.sendStatus(204);
  });
}

management.get('/food', async (_req, res) =>
  res.json(await FoodItem.find().sort({ createdAt: -1 }).lean()),
);
async function writeFood(req, res) {
  const saved = await mongoose.connection.transaction(async (session) => {
    // Serialize category deletion against assignments to the same category.
    const linked = await Category.updateOne(
      { _id: req.body.category },
      { $inc: { __v: 1 } },
      { session, timestamps: false },
    );
    if (!linked.matchedCount) throw new HttpError(404, 'Select an existing category.');
    const item = req.params.id
      ? await FoodItem.findById(req.params.id).session(session)
      : new FoodItem();
    if (!item) throw new HttpError(404, 'Food not found.');
    item.set(req.body);
    return item.save({ session });
  });
  res.status(req.params.id ? 200 : 201).json(saved);
}
management.post('/food', validate(food), writeFood);
management.put('/food/:id', validate(food), writeFood);
management.patch(
  '/food/:id/archive',
  validate(z.strictObject({ isDeleted: z.boolean() })),
  async (req, res) => {
    const item = await lookup(FoodItem, req.params.id);
    item.isDeleted = req.body.isDeleted;
    res.json(await item.save());
  },
);
async function imageChange(req, res) {
  const item = await lookup(FoodItem, req.params.id);
  const old = { image: item.image, imageKey: item.imageKey, imageAssetId: item.imageAssetId };
  const replacement =
    req.method === 'DELETE'
      ? { image: undefined, imageKey: undefined, imageAssetId: undefined }
      : await saveImage(req.file);
  item.set(replacement);
  try {
    await item.save();
  } catch (error) {
    await retireImage(replacement).catch(() => console.error('Image cleanup failed.'));
    throw error;
  }
  try {
    await retireImage(old);
  } catch {
    return res.json({
      ...item.toObject(),
      warning: 'Dish saved. The previous photo could not be removed from storage.',
    });
  }
  res.json(item);
}
management.post('/food/:id/image', upload, imageChange);
management.delete('/food/:id/image', imageChange);
