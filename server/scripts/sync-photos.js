// Read-only unless given an explicit mode and the digest of the reviewed change set.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { FoodItem } from '../src/models/FoodItem.js';
import { uploadPhoto } from '../src/services/cloudinary.js';
import { checkCloudinary, CheckError } from './cloudinary.js';
import { seedId } from './seed-menu.js';
import { menu } from './menu/catalogue.js';
import { picture } from './menu/artwork.js';
import { readPhoto } from './menu/photos.js';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const digest = (rows) => hash(JSON.stringify(rows));
const projection = {
  name: 1,
  category: 1,
  foodType: 1,
  isDeleted: 1,
  image: 1,
  imageKey: 1,
  imageAssetId: 1,
};

class PhotoError extends Error {}

export async function photoPlan(foods) {
  const rows = [];
  for (const dish of menu) {
    const id = String(seedId('food', dish.name));
    const food = foods.find((item) => String(item._id) === id);
    // Never infer ownership from a name or from a URL prefix.
    if (
      !food ||
      food.isDeleted !== false ||
      food.name !== dish.name ||
      food.foodType !== 'Veg' ||
      String(food.category) !== String(seedId('category', dish.category)) ||
      'imageKey' in food ||
      'imageAssetId' in food ||
      !food.image
    )
      continue;
    const legacy = await picture(dish.artwork);
    if (food.image !== legacy.image) continue;
    const { image, buffer } = await readPhoto(dish.name);
    rows.push({ id, name: dish.name, before: food.image, image, sha256: hash(buffer) });
  }
  return { rows, key: digest(rows), skipped: foods.length - rows.length };
}

export async function verifyDelivery(photo, sha256) {
  const url = new URL(photo.image);
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (
    url.origin !== 'https://res.cloudinary.com' ||
    url.username ||
    url.password ||
    !url.pathname.startsWith('/' + cloud + '/image/upload/') ||
    !/^smart-canteen\/food-[a-f0-9-]{36}$/.test(photo.imageKey) ||
    !url.pathname.endsWith('/' + photo.imageKey + '.webp') ||
    !photo.imageAssetId ||
    typeof photo.imageAssetId !== 'string'
  )
    throw new PhotoError('Cloudinary delivery URL or asset identity did not match the upload.');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (
    !response.ok ||
    response.headers.get('content-type') !== 'image/webp' ||
    hash(Buffer.from(await response.arrayBuffer())) !== sha256
  )
    throw new PhotoError('Cloudinary delivery did not return the expected WebP bytes.');
}

// Only original seeded references without ownership metadata can enter a batch.
// Avoid document saves, timestamps and upserts. Compare the old image fields in
// the same transaction so a concurrent Admin edit cancels the entire change.
async function changeReferences(rows, photos, rollback) {
  await mongoose.connection.transaction(async (session) => {
    for (const row of rows) {
      const { image, imageKey, imageAssetId } = photos.get(row.id);
      const current = { image, imageKey, imageAssetId };
      const legacy = {
        image: row.before,
        imageKey: { $exists: false },
        imageAssetId: { $exists: false },
      };
      const filter = {
        _id: new mongoose.Types.ObjectId(row.id),
        name: row.name,
        foodType: 'Veg',
        isDeleted: false,
        category: seedId('category', menu.find((dish) => dish.name === row.name).category),
      };
      const result = await FoodItem.collection.updateOne(
        { ...filter, ...(rollback ? current : legacy) },
        rollback
          ? { $set: { image: row.before }, $unset: { imageKey: '', imageAssetId: '' } }
          : { $set: current },
        { session },
      );
      if (!result.matchedCount) {
        const alreadyRestored =
          rollback &&
          (await FoodItem.collection.findOne(
            { ...filter, ...legacy },
            { session, projection: { _id: 1 } },
          ));
        if (!alreadyRestored)
          throw new PhotoError('A dish changed. The transaction was cancelled.');
      }
    }
  });
}

async function existing(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
const save = (file, data) => writeFile(file, JSON.stringify(data), { flag: 'wx', mode: 0o600 });

export async function syncPhotos({
  mode = '--dry-run',
  key,
  root = new URL('../.local/photo-sync/', import.meta.url),
  check = checkCloudinary,
  upload = uploadPhoto,
  verify = verifyDelivery,
} = {}) {
  if (!['--dry-run', '--apply', '--rollback'].includes(mode)) throw new Error('Invalid mode');
  const rollback = mode === '--rollback';
  let plan;
  if (!rollback) {
    plan = await photoPlan(await FoodItem.collection.find({}, { projection }).toArray());
    if (mode === '--dry-run' || !plan.rows.length) return plan;
    if (plan.key !== key) throw new PhotoError('The plan changed. Review a fresh dry run.');
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid digest');
  const folder = new URL(key + '/', root);
  if (!rollback) await mkdir(folder, { recursive: true, mode: 0o700 });
  const lock = new URL('running', folder);
  await save(lock, process.pid);
  try {
    const backup = new URL('original.json', folder);
    let rows = await existing(backup);
    if (!rows && !rollback) {
      rows = plan.rows;
      await save(backup, rows);
    }
    if (!Array.isArray(rows) || digest(rows) !== key) throw new Error('Invalid rollback data');
    if (!rollback) await check();
    const photos = new Map();
    for (const row of rows) {
      const receipt = new URL(row.id + '.json', folder);
      let photo = await existing(receipt);
      if (!photo) {
        if (rollback) throw new Error('Incomplete upload batch');
        const { buffer } = await readPhoto(row.name);
        if (hash(buffer) !== row.sha256) throw new Error('Local file changed');
        photo = await upload(buffer);
        // Keep the upload receipt before verifying so a network retry reuses it.
        await save(receipt, photo);
      }
      if (
        ![photo.image, photo.imageKey, photo.imageAssetId].every((v) => typeof v === 'string' && v)
      )
        throw new PhotoError('Missing or invalid upload receipt.');
      if (!rollback) await verify(photo, row.sha256);
      photos.set(row.id, photo);
    }
    await changeReferences(rows, photos, rollback);
    return { rows, key };
  } finally {
    await unlink(lock);
  }
}

async function run() {
  const [mode = '--dry-run', key, ...extra] = process.argv.slice(2);
  if (extra.length || (mode === '--dry-run' ? key !== undefined : !key))
    throw new Error('Invalid arguments');
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Missing database');
  await mongoose.connect(uri, {
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 15000,
  });
  if (mongoose.connection.name !== 'smart_canteen') throw new Error('Wrong database');
  const result = await syncPhotos({ mode, key });
  for (const row of result.rows) console.log(row.name, row.image);
  console.log({
    mode,
    candidates: result.rows.length,
    skipped: result.skipped,
    digest: result.key,
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run()
    .catch((error) => {
      // Raw database and provider errors may contain connection or account details.
      let reason = 'Check the reviewed digest, Cloudinary access and local receipts.';
      if (error instanceof PhotoError || error instanceof CheckError) reason = error.message;
      if (error.name === 'MongooseServerSelectionError')
        reason = 'Cannot reach Atlas. Check network access and TLS.';
      console.error('Photo sync stopped.', reason, 'No assets deleted.');
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
