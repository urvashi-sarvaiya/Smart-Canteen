import { Schema, model } from 'mongoose';
import { customerTypes } from './fields.js';

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: {
    type: String, required: true, trim: true, lowercase: true, unique: true,
    maxlength: 254, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  passwordHash: {
    type: String, select: false, trim: true,
    required() { return !this.google?.sub; },
  },
  phoneNumber: { type: String, trim: true, match: /^\+?[1-9]\d{7,14}$/ },
  collegeId: { type: String, trim: true, uppercase: true, minlength: 1, maxlength: 64 },
  customerType: {
    type: String, enum: customerTypes,
    required() { return this.role === 'Customer'; },
  },
  role: { type: String, enum: ['Customer', 'Admin'], required: true, default: 'Customer' },
  google: {
    sub: { type: String, trim: true, minlength: 1 },
    picture: { type: String, trim: true, maxlength: 2048 },
  },
  sessionVersion: { type: Number, default: 0, min: 0, select: false },
}, { timestamps: true });

// Only supplied identifiers participate in these unique indexes.
userSchema.index({ collegeId: 1 }, {
  unique: true, partialFilterExpression: { collegeId: { $type: 'string' } },
});
userSchema.index({ 'google.sub': 1 }, {
  unique: true, partialFilterExpression: { 'google.sub': { $type: 'string' } },
});

export const User = model('User', userSchema);
