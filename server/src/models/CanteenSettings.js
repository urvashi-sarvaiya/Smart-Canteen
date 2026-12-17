import { Schema, model } from 'mongoose';

const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;
const hoursSchema = new Schema({
  opensAt: { type: String, required: true, match: clockTime },
  closesAt: { type: String, required: true, match: clockTime },
}, { _id: false });

hoursSchema.pre('validate', function () {
  if (this.opensAt >= this.closesAt) {
    this.invalidate('closesAt', 'Closing time must be after opening time.');
  }
});

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const weeklyHours = {};
for (const day of days) {
  weeklyHours[day] = { type: hoursSchema, default: null };
}

// Holidays are local calendar dates, independent of the server's time zone.
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

const canteenSettingsSchema = new Schema({
  pickupLocation: { type: String, trim: true, maxlength: 150, default: 'Main canteen counter' },
  supportEmail: { type: String, trim: true, maxlength: 254 },
  supportPhone: { type: String, trim: true, maxlength: 20 },
  _id: { type: String, enum: ['canteen'], default: 'canteen', required: true },
  weeklyHours,
  holidays: {
    type: [{ type: String, required: true, validate: isCalendarDate }],
    required: true,
    validate: (dates) => new Set(dates).size === dates.length,
  },
}, { timestamps: true, optimisticConcurrency: true });

export const CanteenSettings = model('CanteenSettings', canteenSettingsSchema);
