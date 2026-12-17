import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { googleClient } from '../auth/google.js';
import { validate } from '../auth/validation.js';
import { Announcement, Category, FoodItem, Review, Order } from '../models/index.js';
import { HttpError } from '../middleware/errors.js';
import { opening, available, withWait } from '../services/canteen.js';

export const publicRoutes = Router();
publicRoutes.get('/menu', async (_req, res) => {
  const now = new Date();
  const [categories, foods, ratings, sales, announcements, canteen] = await Promise.all([
    Category.find({ isActive: true }).lean(),
    FoodItem.find({ isDeleted: false })
      .select('-imageKey -imageAssetId')
      .populate('category', 'name isActive')
      .lean(),
    Review.aggregate([
      { $group: { _id: '$foodItem', rating: { $avg: '$rating' }, reviews: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { orderStatus: 'Completed' } },
      { $unwind: '$items' },
      { $group: { _id: '$items.foodItem', sold: { $sum: '$items.quantity' } } },
    ]),
    Announcement.find({
      isPublished: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
      ],
    })
      .sort({ createdAt: -1 })
      .lean(),
    opening(),
  ]);
  const stars = new Map(ratings.map((r) => [String(r._id), r]));
  const counts = new Map(sales.map((s) => [String(s._id), s.sold]));
  const items = foods
    .filter((food) => food.category?.isActive)
    .map((food) => {
      const stats = stars.get(String(food._id));
      return {
        ...food,
        available: available(food),
        rating: stats?.rating ?? 0,
        reviews: stats?.reviews ?? 0,
        sold: counts.get(String(food._id)) ?? 0,
      };
    });
  res.json({ categories, items, announcements, canteen, googleEnabled: Boolean(googleClient) });
});

publicRoutes.get('/food/:id/reviews', async (req, res) => {
  const reviews = await Review.find({ foodItem: req.params.id })
    .select('customer writtenReview rating createdAt')
    .populate('customer', 'name')
    .sort({ createdAt: -1 });
  res.json(
    reviews.map((r) => ({
      name: r.customer?.name.split(' ')[0] || 'Customer',
      rating: r.rating,
      writtenReview: r.writtenReview,
      createdAt: r.createdAt,
    })),
  );
});

publicRoutes.get('/menu-qr.png', async (_req, res) => {
  const url = new URL('/menu?source=qr', env.clientOrigin);
  res
    .type('png')
    .send(await QRCode.toBuffer(url.toString(), { width: 640, margin: 4, errorCorrectionLevel: 'M' }));
});

publicRoutes.post(
  '/track',
  rateLimit({
    limit: 20,
    windowMs: 10 * 60000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Tracking limit reached. Try again later.' },
  }),
  validate(
    z.strictObject({ token: z.number().int().positive(), pickupCode: z.string().regex(/^\d{6}$/) }),
  ),
  async (req, res) => {
    const order = await Order.findOne(req.body);
    if (!order) throw new HttpError(404, 'Check the token and pickup code.');
    const { token, orderStatus, waitMinutes } = await withWait(order);
    res.json({ token, orderStatus, waitMinutes });
  },
);
