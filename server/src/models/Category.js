import { Schema, model } from 'mongoose';

const categorySchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  isActive: { type: Boolean, required: true, default: true },
}, { timestamps: true });

categorySchema.index({ name: 1 }, {
  unique: true, collation: { locale: 'en', strength: 2 },
});

export const Category = model('Category', categorySchema);
