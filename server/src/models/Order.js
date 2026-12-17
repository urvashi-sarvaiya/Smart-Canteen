import { Schema, model } from 'mongoose';
import { Counter } from './Counter.js';
import { User } from './User.js';
import { FoodItem } from './FoodItem.js';
import { customerTypes, foodTypes, integer, reference, uniqueItems } from './fields.js';

const orderItemSchema = new Schema(
  {
    foodItem: reference('FoodItem'),
    quantity: integer(1),
    name: { type: String, required: true },
    unitPricePaise: integer(0),
    preparationTimeMinutes: Number,
    foodType: { type: String, enum: foodTypes, required: true },
    image: String,
  },
  { _id: false },
);

const customerDetailsSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: String,
    collegeId: String,
    customerType: { type: String, enum: customerTypes, required: true },
  },
  { _id: false },
);

const statuses = [
  'Pending',
  'Accepted',
  'Preparing',
  'Ready',
  'Collected',
  'Completed',
  'Cancelled',
  'Rejected',
];

const orderSchema = new Schema(
  {
    checkoutKey: { type: String, unique: true, sparse: true, immutable: true },
    pickupCode: { type: String, immutable: true },
    paidAt: Date,
    stageStartedAt: Date,
    customer: { ...reference('User'), immutable: true },
    customerDetails: { type: customerDetailsSchema, required: true, immutable: true },
    token: {
      ...integer(1),
      unique: true,
      immutable: true,
      // New orders receive their token after validation, just before insertion.
      required() {
        return !this.isNew;
      },
    },
    items: {
      type: [orderItemSchema],
      required: true,
      immutable: true,
      validate: {
        validator: (items) => items.length > 0 && uniqueItems(items),
        message: 'An order requires at least one item and no duplicate foods.',
      },
    },
    totalAmountPaise: { ...integer(0), immutable: true },
    notes: { type: String, trim: true, maxlength: 1000 },
    orderSource: { type: String, enum: ['QR', 'Website'], required: true, immutable: true },
    paymentMethod: { type: String, enum: ['Cash', 'UPI'], required: true },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      required: true,
      default: 'Pending',
    },
    notifications: [
      {
        status: { type: String, enum: statuses, required: true },
        createdAt: { type: Date, default: Date.now },
        read: { type: Boolean, default: false },
      },
    ],
    orderStatus: {
      type: String,
      required: true,
      default: 'Pending',
      enum: statuses,
    },
  },
  { timestamps: true, optimisticConcurrency: true },
);

orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, createdAt: 1 });
orderSchema.index({ orderStatus: 1, token: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ paidAt: -1 });

// Resolve references once on creation. Existing orders never consult live menu prices.
orderSchema.pre('validate', async function () {
  if (!this.isNew || !this.customer || !this.items?.length || this.items.includes(null)) return;

  const customer = await User.findOne({ _id: this.customer, role: 'Customer' })
    .select('name email phoneNumber collegeId customerType -_id')
    .session(this.$session())
    .lean();
  if (!customer) {
    this.invalidate('customer', 'Customer does not exist.');
    return;
  }
  this.customerDetails = { ...customer, ...this.$locals.contact };

  const ids = this.items.map((line) => line.foodItem);
  const foods = await FoodItem.find({ _id: { $in: ids }, isDeleted: false, isAvailable: true })
    .select('name pricePaise foodType image preparationTimeMinutes')
    .session(this.$session())
    .lean();
  const menu = new Map(foods.map((food) => [String(food._id), food]));

  let total = 0;
  for (const [index, line] of this.items.entries()) {
    const food = menu.get(String(line.foodItem));
    if (!food) {
      this.invalidate(`items.${index}.foodItem`, 'Food item is missing or unavailable.');
      continue;
    }
    line.name = food.name;
    line.foodType = food.foodType;
    line.unitPricePaise = food.pricePaise;
    line.preparationTimeMinutes = food.preparationTimeMinutes;
    line.image = food.image;
    total += food.pricePaise * line.quantity;
  }
  this.totalAmountPaise = total;
});

orderSchema.pre('save', async function () {
  if (this.isNew) {
    this.token = await Counter.nextOrderToken(this.$session());
    return;
  }
  if (this.isModified('items') || this.isModified('customerDetails')) {
    throw new Error('Order snapshots cannot be changed.');
  }
});

// Bulk inserts and replacements bypass document creation and snapshot validation.
orderSchema.pre(['insertMany', 'bulkWrite', 'replaceOne', 'findOneAndReplace'], function () {
  throw new Error('Use Order.create() or document.save() for orders.');
});

orderSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], function () {
  const update = this.getUpdate();
  if (this.getOptions().upsert || Array.isArray(update)) {
    throw new Error('Create orders with Order.create().');
  }
  for (const [key, value] of Object.entries(update)) {
    if (key === '$rename') throw new Error('Order fields cannot be renamed.');
    const paths = key.startsWith('$') ? Object.keys(value) : [key];
    if (paths.some((path) => /^(items|customerDetails)(\.|$)/.test(path))) {
      throw new Error('Order snapshots cannot be changed.');
    }
  }
});

export const Order = model('Order', orderSchema);
