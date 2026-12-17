import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Category } from '../src/models/Category.js';
import { FoodItem } from '../src/models/FoodItem.js';
import { configured, uploadPhoto } from '../src/services/cloudinary.js';
import { checkCloudinary } from './cloudinary.js';
import { groups, menu } from './menu/catalogue.js';
import { picture } from './menu/artwork.js';

const normalize = (name) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

// Stable IDs let renamed or retired seed entries stay that way on later runs.
function seedId(type, name) {
  const key = 'smart-canteen/menu/v1/' + type + '/' + normalize(name);
  return new mongoose.Types.ObjectId(createHash('sha256').update(key).digest().subarray(0, 12));
}

export async function seedMenu({ dryRun = false, check, upload } = {}) {
  const categories = await Category.find().select('name isActive').lean();
  // Include archived dishes and look across all categories, even if a dish moved.
  const foods = await FoodItem.find().select('name').lean();
  const pendingCategories = [];
  const categoryByName = new Map();
  for (const name of Object.keys(groups)) {
    const _id = seedId('category', name);
    const existing =
      categories.find((c) => normalize(c.name) === normalize(name)) ??
      categories.find((c) => c._id.equals(_id));
    if (!existing) pendingCategories.push({ _id, name, isActive: true });
    if (!existing || existing.isActive) categoryByName.set(name, existing?._id ?? _id);
  }

  const pending = [];
  const pictures = new Map();
  const names = new Set(foods.map((item) => normalize(item.name)));
  const ids = new Set(foods.map((item) => String(item._id)));
  for (const { category, artwork, ...fields } of menu) {
    const _id = seedId('food', fields.name);
    const name = normalize(fields.name);
    if (!categoryByName.has(category) || names.has(name) || ids.has(String(_id))) continue;
    names.add(name);
    if (!pictures.has(artwork)) pictures.set(artwork, await picture(artwork));
    const { image, buffer } = pictures.get(artwork);
    const item = { ...fields, _id, image, category: categoryByName.get(category) };
    await new FoodItem(item).validate();
    pending.push({ item, buffer });
  }

  const result = {
    dryRun,
    newCategories: pendingCategories.length,
    newItems: pending.length,
    skippedItems: menu.length - pending.length,
    uploads: 0,
    illustrations: pending.filter(({ buffer }) => !buffer).length,
    bundledPhotos: pending.filter(({ buffer }) => buffer).length,
  };
  if (dryRun || (!pending.length && !pendingCategories.length)) return result;

  // Only new dishes with a real photo are eligible. Stop on the first denial.
  if (check && upload && result.bundledPhotos) {
    try {
      await check();
      for (const { item, buffer } of pending) {
        if (!buffer) continue;
        Object.assign(item, await upload(buffer));
        result.uploads++;
        result.bundledPhotos--;
      }
    } catch {
      console.warn('Cloudinary unavailable. Remaining photos use bundled files.');
    }
  }
  // Uploads are outside the retryable transaction. No update, delete or upsert
  // is issued, so a concurrent insert can only abort the batch.
  await mongoose.connection.transaction(async (session) => {
    if (pendingCategories.length) await Category.insertMany(pendingCategories, { session });
    if (pending.length)
      await FoodItem.insertMany(
        pending.map(({ item }) => item),
        { session },
      );
  });
  return result;
}

async function run() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some((arg) => arg !== '--dry-run')) {
    console.error('Use npm run seed:menu or npm run seed:menu -- --dry-run.');
    process.exitCode = 1;
    return;
  }
  try {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri) throw new Error();
    await mongoose.connect(uri, {
      autoCreate: false,
      autoIndex: false,
      serverSelectionTimeoutMS: 15000,
    });
    if (mongoose.connection.name !== 'smart_canteen') {
      console.error('Expected database smart_canteen. No writes attempted.');
      process.exitCode = 1;
      return;
    }
    const result = await seedMenu({
      dryRun: args.includes('--dry-run'),
      check: configured ? checkCloudinary : undefined,
      upload: uploadPhoto,
    });
    console.log(result);
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch(() => {
    console.error('Menu seed failed. Check connectivity and run a dry run before retrying.');
    process.exitCode = 1;
  });
}
