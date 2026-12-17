import { randomInt, createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Cart, FoodItem, Order } from '../models/index.js';
import { refreshOrders } from './live.js';
import { HttpError } from '../middleware/errors.js';
import { available, opening, preparation, queue, stages } from './canteen.js';

export async function cartView(customer, session = null) {
  const cart = await Cart.findOne({ customer }).session(session);
  const lines = cart?.items ?? [];
  const foods = await FoodItem.find({ _id: { $in: lines.map((line) => line.foodItem) } })
    .session(session)
    .populate('category', 'isActive')
    .lean();
  const lookup = new Map(foods.map((food) => [String(food._id), food]));
  const items = lines.map(({ foodItem, quantity }) => {
    const food = lookup.get(String(foodItem));
    return {
      foodItem,
      quantity,
      name: food?.name ?? 'Unavailable item',
      image: food?.image,
      pricePaise: food?.pricePaise ?? 0,
      preparationTimeMinutes: food?.preparationTimeMinutes,
      stockQuantity: food?.stockQuantity,
      available: available(food) && quantity <= food.stockQuantity,
    };
  });
  const totalPaise = items.reduce((sum, item) => sum + item.quantity * item.pricePaise, 0);
  if (!Number.isSafeInteger(totalPaise))
    throw new HttpError(400, 'Cart total exceeds the supported amount.');
  const key = createHash('sha256')
    .update(
      JSON.stringify([
        customer,
        cart?._id,
        cart?.__v,
        items.map((i) => [i.foodItem, i.quantity, i.pricePaise]),
      ]),
    )
    .digest('hex');
  const canteen = await opening(session);
  const view = { items, open: canteen.open, canteen, totalPaise, key };
  if (!session) view.waitMinutes = items.length ? (await queue()).minutes + preparation(items) : 0;
  return { cart, view };
}

export async function place(customer, body) {
  const { key, name, phoneNumber, notes, orderSource, paymentMethod } = body;
  const result = await mongoose.connection.transaction(async (session) => {
    const previous = await Order.findOne({ customer, checkoutKey: key }).session(session);
    if (previous) return { order: previous, created: false };
    const { cart, view } = await cartView(customer, session);
    if (!view.open) throw new HttpError(409, 'The canteen is closed.');
    if (!cart?.items.length || view.key !== key)
      throw new HttpError(409, 'Your cart or prices changed. Review your cart again.');
    if (view.items.some((item) => !item.available))
      throw new HttpError(409, 'Remove unavailable items before ordering.');
    const order = new Order({
      customer,
      items: cart.items.toObject(),
      checkoutKey: key,
      notifications: [{ status: 'Pending' }],
      notes,
      orderSource,
      paymentMethod,
      pickupCode: String(randomInt(100000, 1000000)),
      stageStartedAt: new Date(),
    });
    order.$locals.contact = { name, phoneNumber };
    await order.save({ session });
    cart.items = [];
    await cart.save({ session });
    return { order, created: true };
  });
  if (result.created) refreshOrders(result.order.customer);
  return result;
}

export async function transition(order, next) {
  const current = order.orderStatus;
  const position = stages.indexOf(current);
  const cancel = next === 'Cancelled' && ['Pending', 'Accepted'].includes(current);
  const reject = next === 'Rejected' && current === 'Pending';
  if (!cancel && !reject) {
    if (position < 0 || stages[position + 1] !== next)
      throw new HttpError(409, 'That status change is not allowed.');
    if (next === 'Collected' && order.paymentStatus !== 'Paid')
      throw new HttpError(409, 'Confirm payment before collection.');
    if (position < 3) {
      const earlier = await Order.exists({
        token: { $lt: order.token },
        orderStatus: { $in: stages.slice(0, position + 1) },
      });
      if (earlier) throw new HttpError(409, 'Process earlier tokens first.');
    }
  } else if (order.paymentStatus === 'Paid')
    throw new HttpError(409, 'A paid order cannot be cancelled.');
  order.orderStatus = next;
  order.notifications.push({ status: next });
  order.stageStartedAt = new Date();
  await order.save();
  refreshOrders(order.customer);
  return order;
}
