import { Schema, model } from 'mongoose';
import { reference, uniqueItems } from './fields.js';

const wishlistSchema = new Schema({
  customer: { ...reference('User'), unique: true },
  foodItems: {
    type: [reference('FoodItem')], required: true,
    validate: { validator: uniqueItems, message: 'Duplicate wishlist item.' },
  },
}, { timestamps: true, optimisticConcurrency: true });

export const Wishlist = model('Wishlist', wishlistSchema);
