import { Schema, model } from 'mongoose';
import { integer, reference } from './fields.js';
import { Order } from './Order.js';

const reviewSchema = new Schema({
  customer: { ...reference('User'), immutable: true },
  foodItem: { ...reference('FoodItem'), immutable: true },
  order: { ...reference('Order'), immutable: true },
  rating: integer(1, 5),
  writtenReview: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true });

reviewSchema.index({ customer: 1, order: 1, foodItem: 1 }, { unique: true });
reviewSchema.index({ foodItem: 1, createdAt: -1 });

reviewSchema.pre('validate', async function () {
  if (!this.isNew || !this.customer || !this.foodItem || !this.order) return;
  const purchase = await Order.exists({
    _id: this.order, customer: this.customer, 'items.foodItem': this.foodItem,
  }).session(this.$session());
  if (!purchase) {
    this.invalidate('order', 'The item must belong to this customer’s order.');
  }
});

export const Review = model('Review', reviewSchema);
