import { Schema, model } from 'mongoose';
import { integer, reference } from './fields.js';
import { Order } from './Order.js';

const complaintSchema = new Schema({
  customer: { ...reference('User'), immutable: true },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  orderToken: { ...integer(1), required: false, immutable: true },
  resolvedAt: Date,
}, { timestamps: true });

complaintSchema.index({ customer: 1, createdAt: -1 });
complaintSchema.index({ orderToken: 1 }, { sparse: true });
complaintSchema.pre('validate', async function () {
  if (!this.isNew || !this.customer || this.orderToken == null) return;
  const order = await Order.exists({
    token: this.orderToken, customer: this.customer,
  }).session(this.$session());
  if (!order) {
    this.invalidate('orderToken', 'The token must belong to this customer.');
  }
});

complaintSchema.virtual('order', {
  ref: 'Order', localField: 'orderToken', foreignField: 'token', justOne: true,
});

export const Complaint = model('Complaint', complaintSchema);
