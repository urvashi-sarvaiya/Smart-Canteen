import { Schema, model } from 'mongoose';
import { integer } from './fields.js';

const counterSchema = new Schema(
  {
    _id: { type: String, required: true },
    sequence: integer(0),
  },
  { timestamps: true },
);

counterSchema.statics.nextOrderToken = async function (session) {
  // A single persistent key spans all days, customers and ordering channels.
  const counter = await this.findOneAndUpdate(
    { _id: 'orderToken' },
    { $inc: { sequence: 1 } },
    {
      upsert: true,
      returnDocument: 'after',
      ...(session?.inTransaction() ? { session } : { writeConcern: { w: 'majority' } }),
    },
  );
  if (!Number.isSafeInteger(counter.sequence)) {
    throw new RangeError('Order token exceeds the safe integer range.');
  }
  return counter.sequence;
};

export const Counter = model('Counter', counterSchema);
