import { Schema, model } from 'mongoose';
import { integer, reference, uniqueItems } from './fields.js';

const cartItemSchema = new Schema({
  foodItem: reference('FoodItem'),
  quantity: integer(1),
}, { _id: false });

const cartSchema = new Schema({
  customer: { ...reference('User'), unique: true },
  items: {
    type: [cartItemSchema], required: true,
    validate: { validator: uniqueItems, message: 'Combine duplicate cart items.' },
  },
}, { timestamps: true, optimisticConcurrency: true });

export const Cart = model('Cart', cartSchema);
