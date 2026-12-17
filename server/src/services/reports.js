import { Order } from '../models/Order.js';
import { dayRange, localTime } from './canteen.js';
import { z } from 'zod';

const dates = z.strictObject({ from: z.iso.date(), to: z.iso.date() });
export async function report(input) {
  const today = localTime().date;
  const { from, to } = dates.parse(
    input && Object.keys(input).length ? input : { from: today, to: today },
  );
  const range = dayRange(from, to);
  const orders = await Order.find({ createdAt: range })
    .select('token orderStatus paymentMethod paymentStatus totalAmountPaise createdAt')
    .lean();
  const totals = {
    orders: orders.length,
    paid: 0,
    unpaid: 0,
    revenue: 0,
    unpaidTotal: 0,
    Cash: 0,
    UPI: 0,
    void: 0,
  };
  for (const order of orders) {
    if (['Cancelled', 'Rejected'].includes(order.orderStatus)) {
      totals.void++;
    } else if (order.paymentStatus === 'Paid') {
      totals.paid++;
      totals.revenue += order.totalAmountPaise;
      totals[order.paymentMethod] += order.totalAmountPaise;
    } else {
      totals.unpaid++;
      totals.unpaidTotal += order.totalAmountPaise;
    }
  }
  const best = await bestSellers({
    createdAt: range,
    paymentStatus: 'Paid',
    orderStatus: { $nin: ['Cancelled', 'Rejected'] },
  });
  return { from, to, totals, best, orders };
}

export function bestSellers(filter) {
  return Order.aggregate([
    { $match: filter },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.foodItem',
        name: { $last: '$items.name' },
        quantity: { $sum: '$items.quantity' },
        amount: { $sum: { $multiply: ['$items.quantity', '$items.unitPricePaise'] } },
      },
    },
    { $sort: { quantity: -1 } },
    {
      $lookup: {
        from: 'fooditems',
        localField: '_id',
        foreignField: '_id',
        pipeline: [{ $project: { image: 1, _id: 0 } }],
        as: 'dish',
      },
    },
    { $set: { image: { $first: '$dish.image' } } },
    { $unset: 'dish' },
  ]);
}

export function csv({ orders, totals, best }) {
  const money = (n) => (n / 100).toFixed(2);
  const rows = [
    ['Token', 'Order time (IST)', 'Status', 'Method', 'Payment', 'Total (INR)'],
    ...orders.map((o) => [
      o.token,
      o.createdAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      o.orderStatus,
      o.paymentMethod,
      o.paymentStatus,
      money(o.totalAmountPaise),
    ]),
    [],
    ['Orders', 'Paid', 'Unpaid', 'Cancelled or rejected', 'Revenue', 'Unpaid total', 'Cash', 'UPI'],
    [
      totals.orders,
      totals.paid,
      totals.unpaid,
      totals.void,
      money(totals.revenue),
      money(totals.unpaidTotal),
      money(totals.Cash),
      money(totals.UPI),
    ],
    [],
    ['Food', 'Portions', 'Revenue (INR)'],
    ...best.map((b) => [b.name, b.quantity, money(b.amount)]),
  ];
  function cell(value) {
    const text = String(value)
      .replace(/^\s*[=+@-]/, "'$&")
      .replaceAll('"', '""');
    return '"' + text + '"';
  }
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
