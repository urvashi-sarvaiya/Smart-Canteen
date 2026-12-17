import { Router } from 'express';
import { z } from 'zod';
import { User, FoodItem, Wishlist, Cart, Order, Review, Complaint } from '../models/index.js';
import { publicUser, requireAuth, requireRole } from '../auth/session.js';
import { validate, name, register } from '../auth/validation.js';
import { HttpError } from '../middleware/errors.js';
import { available, withWait } from '../services/canteen.js';
import { cartView, place, transition } from '../services/orders.js';
import { subscribe } from '../services/live.js';

export const customer = Router();
customer.use(requireAuth, requireRole('Customer'));
const contact = { name, phoneNumber: register.shape.phoneNumber };
const id = z.string().regex(/^[a-f\d]{24}$/i);

const feedSize = 30;
customer.get('/events', subscribe);
customer.get('/notifications', async (req, res) => {
  const feed = await Order.aggregate([
    { $match: { customer: req.user._id } },
    { $project: { token: 1, notifications: 1 } },
    { $unwind: '$notifications' },
    { $sort: { 'notifications.createdAt': -1, 'notifications._id': -1 } },
    { $limit: feedSize },
    {
      $project: {
        _id: 0,
        id: '$notifications._id',
        orderId: '$_id',
        token: 1,
        status: '$notifications.status',
        createdAt: '$notifications.createdAt',
        read: '$notifications.read',
      },
    },
  ]);
  res.json(feed);
});
customer.patch(
  '/notifications/read',
  validate(z.strictObject({ ids: z.array(id).min(1).max(feedSize) })),
  async (req, res) => {
    const ids = { $in: req.body.ids };
    await Order.updateMany(
      { customer: req.user._id, 'notifications._id': ids },
      { $set: { 'notifications.$[entry].read': true } },
      { arrayFilters: [{ 'entry._id': ids }], timestamps: false },
    );
    res.sendStatus(204);
  },
);

customer.patch('/profile', validate(z.strictObject(contact)), async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { $set: req.body },
    { returnDocument: 'after' },
  );
  res.json(publicUser(user));
});

customer.get('/wishlist', async (req, res) => {
  const list = await Wishlist.findOne({ customer: req.user.id });
  res.json(list?.foodItems ?? []);
});
customer.put('/wishlist/:id', validate(z.strictObject({ saved: z.boolean() })), async (req, res) => {
  const foodItem = id.parse(req.params.id);
  if (req.body.saved && !(await FoodItem.exists({ _id: foodItem, isDeleted: false })))
    throw new HttpError(404, 'Food not found.');
  const change = req.body.saved
    ? { $addToSet: { foodItems: foodItem } }
    : { $pull: { foodItems: foodItem } };
  const list = await Wishlist.findOneAndUpdate({ customer: req.user.id }, change, {
    upsert: true,
    returnDocument: 'after',
  });
  res.json(list.foodItems);
});

customer.get('/cart', async (req, res) => res.json((await cartView(req.user.id)).view));
customer.put(
  '/cart/:id',
  validate(z.strictObject({ quantity: z.number().int().nonnegative() })),
  async (req, res) => {
    const foodItem = id.parse(req.params.id);
    const { quantity } = req.body;
    const customer = req.user.id;
    if (quantity) {
      const food = await FoodItem.findById(foodItem).populate('category', 'isActive');
      if (!available(food) || food.stockQuantity < quantity)
        throw new HttpError(409, 'Requested quantity is unavailable.');
    }
    const cart = (await Cart.findOne({ customer })) || new Cart({ customer });
    const line = cart.items.find((item) => item.foodItem.equals(foodItem));
    if (!quantity) cart.items = cart.items.filter((item) => !item.foodItem.equals(foodItem));
    else if (line) line.quantity = quantity;
    else cart.items.push({ foodItem, quantity });
    await cart.save();
    res.json((await cartView(customer)).view);
  },
);

customer.post(
  '/orders',
  validate(
    z.strictObject({
      ...contact,
      key: z.string().regex(/^[a-f0-9]{64}$/),
      notes: z.string().trim().max(1000).optional(),
      orderSource: z.enum(['QR', 'Website']),
      paymentMethod: z.enum(['Cash', 'UPI']),
    }),
  ),
  async (req, res) => {
    const { order, created } = await place(req.user.id, req.body);
    res.status(created ? 201 : 200).json(await withWait(order));
  },
);
customer.get('/orders', async (req, res) => {
  res.json(await Order.find({ customer: req.user.id }).sort({ token: -1 }).lean());
});
async function ownOrder(req) {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user.id });
  if (!order) throw new HttpError(404, 'Order not found.');
  return order;
}
customer.get('/orders/:id', async (req, res) => res.json(await withWait(await ownOrder(req))));
customer.post('/orders/:id/cancel', async (req, res) => {
  res.json(await transition(await ownOrder(req), 'Cancelled'));
});

const reviewFields = {
  rating: z.number().int().min(1).max(5),
  writtenReview: z.string().trim().min(1).max(2000),
};
customer.get('/reviews', async (req, res) =>
  res.json(await Review.find({ customer: req.user.id }).lean()),
);
customer.post(
  '/reviews',
  validate(z.strictObject({ ...reviewFields, order: id, foodItem: id })),
  async (req, res) => {
    const customer = req.user.id;
    const { order, foodItem } = req.body;
    if (
      !(await Order.exists({
        _id: order,
        customer,
        orderStatus: 'Completed',
        'items.foodItem': foodItem,
      }))
    ) {
      throw new HttpError(403, 'Reviews require a completed order for this item.');
    }
    res.status(201).json(await Review.create({ ...req.body, customer }));
  },
);
customer.patch('/reviews/:id', validate(z.strictObject(reviewFields)), async (req, res) => {
  const review = await Review.findOneAndUpdate(
    { _id: req.params.id, customer: req.user.id },
    { $set: req.body },
    { returnDocument: 'after' },
  );
  if (!review) throw new HttpError(404, 'Review not found.');
  res.json(review);
});
customer.delete('/reviews/:id', async (req, res) => {
  const result = await Review.deleteOne({ _id: req.params.id, customer: req.user.id });
  if (!result.deletedCount) throw new HttpError(404, 'Review not found.');
  res.sendStatus(204);
});
customer.get('/complaints', async (req, res) => {
  res.json(
    await Complaint.find({ customer: req.user.id })
      .select('subject createdAt resolvedAt orderToken')
      .sort({ createdAt: -1 })
      .lean(),
  );
});
customer.post(
  '/complaints',
  validate(
    z.strictObject({
      subject: z.string().trim().min(1).max(160),
      description: z.string().trim().min(1).max(5000),
      orderToken: z.number().int().positive().optional(),
    }),
  ),
  async (req, res) => {
    await Complaint.create({ ...req.body, customer: req.user.id });
    res.status(201).json({ message: 'Complaint submitted.' });
  },
);
