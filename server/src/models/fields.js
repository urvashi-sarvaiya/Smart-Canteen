import { Schema } from 'mongoose';

export function reference(model) {
  return { type: Schema.Types.ObjectId, ref: model, required: true };
}

export function integer(min, max = Number.MAX_SAFE_INTEGER) {
  return {
    type: Number,
    required: true,
    min,
    max,
    validate: { validator: Number.isSafeInteger, message: '{PATH} must be an integer.' },
  };
}

export function uniqueItems(items) {
  if (items.includes(null)) return false;
  const ids = items.map((item) => String(item.foodItem ?? item));
  return new Set(ids).size === ids.length;
}

export const customerTypes = ['Student', 'Teacher', 'Staff'];
export const foodTypes = ['Veg', 'Non-Veg'];
