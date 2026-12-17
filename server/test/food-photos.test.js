import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { FoodItem } from '../src/models/FoodItem.js';
import { seedId } from '../scripts/seed-menu.js';
import { menu } from '../scripts/menu/catalogue.js';
import { picture } from '../scripts/menu/artwork.js';
import { readPhoto } from '../scripts/menu/photos.js';
import { photoPlan, syncPhotos, verifyDelivery } from '../scripts/sync-photos.js';

const digest = (content) => createHash('sha256').update(content).digest('hex');

test('all 48 seed dishes have distinct WebPs and matching lightweight previews', async () => {
  const hashes = new Set();
  for (const { name } of menu) {
    const { image, buffer } = await readPhoto(name);
    const preview = await readFile(
      new URL('../../client/public' + image.replace('/food/', '/food/small/'), import.meta.url),
    );
    const meta = await sharp(preview).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [480, 360, 'webp']);
    assert.ok(preview.length < 60000);
    for (const bytes of [preview, buffer]) {
      const pixels = await sharp(bytes).raw().toBuffer();
      hashes.add(digest(pixels));
    }
  }
  assert.equal(hashes.size, 96);
});

test('delivery checks reject unrelated hosts, changed bytes and unexpected ownership paths', async (t) => {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  process.env.CLOUDINARY_CLOUD_NAME = 'sample';
  t.after(() => {
    if (cloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = cloud;
  });
  const imageKey = 'smart-canteen/food-' + randomUUID();
  const image = 'https://res.cloudinary.com/sample/image/upload/v1/' + imageKey + '.webp';
  const photo = { image, imageKey, imageAssetId: randomUUID() };
  const { buffer } = await readPhoto('Batata Poha');
  const fetchMock = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(buffer, { headers: { 'Content-Type': 'image/webp' } }),
  );
  for (const fake of [
    image.replace('https:', 'http:'),
    image.replace('res.cloudinary.com', 'example.org'),
    image.replace('smart-canteen/', 'other/'),
    image.replace('/sample/', '/another/'),
  ])
    await assert.rejects(verifyDelivery({ ...photo, image: fake }, digest(buffer)));
  assert.equal(fetchMock.mock.callCount(), 0);
  await assert.rejects(verifyDelivery(photo, digest('different')));
  await verifyDelivery(photo, digest(buffer));
});

test('photo sync preserves custom records, resumes safely and rolls back only unchanged references', async (t) => {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const directory = await mkdtemp(join(tmpdir(), 'canteen-photos-'));
  const root = pathToFileURL(directory + sep);
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
    await rm(directory, { recursive: true, force: true });
  });
  await mongoose.connect(db.getUri('photo_test'));
  const stock = await Promise.all(
    menu.map(async (dish) => ({
      _id: seedId('food', dish.name),
      name: dish.name,
      category: seedId('category', dish.category),
      foodType: 'Veg',
      pricePaise: 1234,
      image: (await picture(dish.artwork)).image,
    })),
  );
  assert.equal(
    (await photoPlan(stock.map((item) => ({ ...item, isDeleted: false })))).rows.length,
    48,
  );
  const [a, b, custom, archived, renamed, other, removed] = stock;
  custom.imageKey = 'protected';
  custom.imageAssetId = randomUUID();
  custom.image = 'https://example.org/admin-photo.webp';
  archived.isDeleted = true;
  renamed.name = 'Different dish';
  other._id = new mongoose.Types.ObjectId();
  delete removed.image;
  await FoodItem.create([a, b, custom, archived, renamed, other, removed]);
  const all = () => FoodItem.find().sort({ _id: 1 }).lean();
  const before = await all();
  const dry = await syncPhotos({ root, check: assert.fail, upload: assert.fail });
  assert.equal(dry.rows.length, 2);
  assert.equal(dry.skipped, 5);
  assert.deepEqual(await all(), before);
  let uploads = 0;
  const options = {
    root,
    mode: '--apply',
    key: dry.key,
    check: async () => {},
    upload: async () => ({
      image: 'https://example.org/' + ++uploads + '.webp',
      imageKey: 'smart-canteen/food-' + randomUUID(),
      imageAssetId: randomUUID(),
    }),
    verify: async () => {},
  };
  await assert.rejects(syncPhotos({ ...options, key: '0'.repeat(64) }));
  await assert.rejects(
    syncPhotos({
      ...options,
      check: async () => {
        throw new Error('denied');
      },
    }),
  );
  assert.equal(uploads, 0);
  await assert.rejects(
    syncPhotos({
      ...options,
      verify: async () => {
        throw new Error('offline');
      },
    }),
  );
  assert.deepEqual(await all(), before);
  assert.equal(uploads, 1);
  await syncPhotos(options);
  assert.equal(uploads, 2);
  assert.equal((await syncPhotos(options)).rows.length, 0);
  assert.equal(uploads, 2);
  const after = await all();
  const exceptImages = (rows) =>
    rows.map((row) => {
      const copy = { ...row };
      for (const key of ['image', 'imageKey', 'imageAssetId']) delete copy[key];
      return copy;
    });
  assert.deepEqual(exceptImages(after), exceptImages(before));
  const lookup = (rows, item) => rows.find((row) => row._id.equals(item._id));
  for (const item of [custom, archived, renamed, other, removed])
    assert.deepEqual(lookup(after, item), lookup(before, item));
  for (const item of [a, b]) assert.ok(lookup(after, item).imageAssetId);
  const rollback = {
    mode: '--rollback',
    root,
    key: dry.key,
    upload: assert.fail,
    check: assert.fail,
  };
  await FoodItem.collection.updateOne({ _id: b._id }, { $set: { image: 'replaced' } });
  await assert.rejects(syncPhotos(rollback));
  assert.deepEqual(lookup(await all(), a), lookup(after, a));
  await FoodItem.collection.updateOne({ _id: b._id }, { $set: { image: lookup(after, b).image } });
  await syncPhotos(rollback);
  await syncPhotos(rollback);
  assert.deepEqual(await all(), before);
});
