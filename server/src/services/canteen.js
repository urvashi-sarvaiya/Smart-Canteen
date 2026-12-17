import { CanteenSettings, Order } from '../models/index.js';
import { HttpError } from '../middleware/errors.js';
import { DateTime } from 'luxon';

export const stages = ['Pending', 'Accepted', 'Preparing', 'Ready', 'Collected', 'Completed'];
export const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const timeZone = 'Asia/Kolkata';
const zone = { zone: timeZone };

export function localTime(now = new Date()) {
  const local = DateTime.fromJSDate(now, zone);
  return {
    day: days[local.weekday % 7],
    date: local.toISODate(),
    time: local.toFormat('HH:mm'),
  };
}

export function dayRange(from, to) {
  const start = DateTime.fromISO(from, zone);
  const end = DateTime.fromISO(to, zone);
  if (!start.isValid || !end.isValid || start > end)
    throw new HttpError(400, 'Choose a valid date range.');
  // Only the query bounds become UTC instants. MongoDB dates are never shifted.
  return { $gte: start.toJSDate(), $lt: end.plus({ days: 1 }).toJSDate() };
}

export function evaluateHours(settings, now = new Date()) {
  const { day, date, time } = localTime(now);
  const hours = settings.weeklyHours[day];
  const holiday = settings.holidays.includes(date);
  const open = Boolean(!holiday && hours && hours.opensAt <= time && time < hours.closesAt);
  let next = DateTime.fromISO(date, zone).plus({ days: 1 });
  if (!holiday && hours && time < hours.closesAt) {
    const boundary = open ? hours.closesAt : hours.opensAt;
    next = DateTime.fromISO(date + 'T' + boundary, zone);
  }
  return {
    open,
    hours,
    holiday,
    date,
    day,
    time,
    timeZone,
    checkedAt: now.toISOString(),
    nextCheckAt: next.toUTC().toISO(),
  };
}

export async function opening(session = null, now) {
  const settings = (await CanteenSettings.findById('canteen').session(session)) || new CanteenSettings();
  return { ...evaluateHours(settings, now), settings };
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
