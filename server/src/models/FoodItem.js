import { Schema, model } from 'mongoose';
import { foodTypes, integer, reference } from './fields.js';

const foodItemSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000 },
  pricePaise: integer(0),
  category: reference('Category'),
  image: { type: String, trim: true, maxlength: 2048 },
  imageKey: String, // Cloudinary public ID or development filename
  imageAssetId: String, // Cloudinary's immutable asset ID
  foodType: { type: String, required: true, enum: foodTypes },
  ingredients: [{ type: String, trim: true, required: true, maxlength: 120 }],
  allergens: [{ type: String, trim: true, required: true, maxlength: 120 }],
  nutrition: {
    caloriesKcal: { type: Number, min: 0 },
    proteinGrams: { type: Number, min: 0 },
    carbohydrateGrams: { type: Number, min: 0 },
    fatGrams: { type: Number, min: 0 },
  },
  preparationTimeMinutes: { ...integer(0), default: 0 },
  stockQuantity: { ...integer(0), default: 0 },
  isAvailable: { type: Boolean, required: true, default: true },
  isFeatured: Boolean,
  isDeleted: { type: Boolean, required: true, default: false },
}, { timestamps: true, optimisticConcurrency: true });

foodItemSchema.index({ category: 1, isDeleted: 1, isAvailable: 1, name: 1 });
foodItemSchema.index({ name: 1, category: 1 }, {
  unique: true,
  collation: { locale: 'en', strength: 2 },
  partialFilterExpression: { isDeleted: false },
});

export const FoodItem = model('FoodItem', foodItemSchema);
