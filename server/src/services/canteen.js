import { CanteenSettings, Order } from '../models/index.js';
import { HttpError } from '../middleware/errors.js';

export const stages = ['Pending', 'Accepted', 'Preparing', 'Ready', 'Collected', 'Completed'];
export const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// India observes UTC+05:30 throughout the year.
export function localTime(now = new Date()) {
  const local = new Date(now.getTime() + 330 * 60000);
  const iso = local.toISOString();
  return { day: days[local.getUTCDay()], date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export function dayRange(from, to) {
  const start = new Date(from + 'T00:00:00+05:30');
  const end = new Date(to + 'T00:00:00+05:30');
  if (!(end >= start)) throw new HttpError(400, 'Choose a valid date range.');
  return { $gte: start, $lt: new Date(end.getTime() + 86400000) };
}

export async function opening(session = null, now = new Date()) {
  const settings = (await CanteenSettings.findById('canteen').session(session)) || new CanteenSettings();
  const { day, date, time } = localTime(now);
  const hours = settings.weeklyHours[day];
  const holiday = settings.holidays.includes(date);
  const open = Boolean(!holiday && hours && hours.opensAt <= time && time < hours.closesAt);
  return { open, hours, holiday, date, day, settings };
}

export function available(food) {
  return Boolean(
    food && !food.isDeleted && food.category?.isActive && food.isAvailable && food.stockQuantity > 0,
  );
}

export function preparation(items) {
  // Dishes in the same order can be prepared together. Extra portions add batch time.
  return Math.max(
    1,
    ...items.map((line) => (line.preparationTimeMinutes ?? 5) + Math.ceil((line.quantity - 1) / 2)),
  );
}

export async function queue() {
  const orders = await Order.find({ orderStatus: { $in: stages.slice(0, 3) } })
    .select('items.quantity items.preparationTimeMinutes orderStatus token stageStartedAt')
    .sort({ token: 1 })
    .lean();
  const waits = new Map();
  let minutes = 0;
  for (const order of orders) {
    const elapsed =
      order.orderStatus === 'Preparing' && order.stageStartedAt
        ? Math.max(0, Math.floor((Date.now() - order.stageStartedAt.getTime()) / 60000))
        : 0;
    minutes += Math.max(1, preparation(order.items) - elapsed);
    waits.set(order.token, minutes);
  }
  return { waits, minutes };
}

export async function withWait(order) {
  const waitMinutes = stages.slice(0, 3).includes(order.orderStatus)
    ? ((await queue()).waits.get(order.token) ?? 0)
    : 0;
  return { ...order.toObject(), waitMinutes };
}
