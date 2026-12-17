import { Schema, model } from 'mongoose';

const announcementSchema = new Schema({
  startsAt: Date,
  endsAt: Date,
  title: { type: String, required: true, trim: true, maxlength: 160 },
  content: { type: String, required: true, trim: true, maxlength: 5000 },
  isPublished: { type: Boolean, required: true, default: false },
}, { timestamps: true });

announcementSchema.index({ isPublished: 1, createdAt: -1 });

export const Announcement = model('Announcement', announcementSchema);
