import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { FoodItem } from '../src/models/FoodItem.js';
import { Order } from '../src/models/Order.js';

// This test process never reads application credentials or contacts a provider.
Object.assign(process.env, {
  NODE_ENV: 'test',
  CLOUDINARY_CLOUD_NAME: 'isolated-test',
  CLOUDINARY_API_KEY: randomUUID(),
  CLOUDINARY_API_SECRET: randomUUID(),
  CLOUDINARY_SETUP_API_KEY: randomUUID(),
  CLOUDINARY_SETUP_API_SECRET: randomUUID(),
});
const { saveImage, retireImage } = await import('../src/services/images.js');
const { deletePhoto } = await import('../src/services/cloudinary.js');
const { checkCloudinary } = await import('../scripts/cloudinary.js');
const png = await sharp({ create: { width: 1500, height: 300, channels: 3, background: 'green' } })
  .png()
  .toBuffer();

test('dynamic folder uploads re-encode supported photos and save distinct secure IDs', async (t) => {
  const db = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  await mongoose.connect(db.getUri('photo_test'));
  const dish = await FoodItem.create({
    name: 'Test dish',
    category: new mongoose.Types.ObjectId(),
    foodType: 'Veg',
    pricePaise: 100,
  });
  const uploaded = [];
  t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
    const stream = new PassThrough();
    stream.once('data', (bytes) => {
      uploaded.push({ options, bytes });
      callback(null, {
        public_id: options.public_id,
        asset_folder: options.asset_folder,
        asset_id: randomUUID(),
        secure_url: 'https://test.invalid/' + options.public_id + '.webp',
      });
    });
    return stream;
  });
  for (const format of ['jpeg', 'webp', 'png']) {
    const buffer = await sharp(png).toFormat(format).toBuffer();
    const photo = await saveImage({ buffer, mimetype: 'image/' + format });
    dish.set(photo);
    await dish.save();
    const item = await FoodItem.findById(dish.id).lean();
    assert.equal(item.image, photo.image);
    assert.equal(item.imageKey, photo.imageKey);
    assert.ok(item.imageAssetId);
    const { options, bytes } = uploaded.at(-1);
    assert.equal(options.asset_folder, 'smart-canteen');
    assert.equal(options.overwrite, false);
    assert.equal(options.public_id, item.imageKey);
    assert.match(item.imageKey, /^smart-canteen\/food-/);
    const meta = await sharp(bytes).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, 1200);
  }
  assert.equal(new Set(uploaded.map((u) => u.options.public_id)).size, 3);
});

test('photo cleanup respects historical orders, other dishes, folder and immutable asset identity', async (t) => {
  const photo = {
    image: 'https://test.invalid/food.webp',
    imageKey: 'smart-canteen/food-' + randomUUID(),
    imageAssetId: randomUUID(),
  };
  const asset = {
    asset_id: photo.imageAssetId,
    asset_folder: 'smart-canteen',
    public_id: photo.imageKey,
    secure_url: photo.image,
    resource_type: 'image',
    type: 'upload',
  };
  const lookup = t.mock.method(cloudinary.api, 'resource_by_asset_id', async () => asset);
  const remove = t.mock.method(cloudinary.api, 'delete_resources_by_asset_ids', async () => ({
    deleted: { [photo.imageAssetId]: 'deleted' },
  }));
  const history = t.mock.method(Order, 'exists', async () => true);
  const shared = t.mock.method(FoodItem, 'exists', async () => true);
  await retireImage(photo);
  history.mock.mockImplementation(async () => false);
  await retireImage(photo);
  shared.mock.mockImplementation(async () => false);
  await retireImage({ ...photo, imageKey: 'unrelated/photo' });
  await retireImage({ ...photo, imageAssetId: undefined });
  assert.equal(lookup.mock.callCount(), 0);
  for (const change of [
    { asset_folder: 'other' },
    { asset_id: randomUUID() },
    { public_id: 'unrelated' },
  ]) {
    lookup.mock.mockImplementation(async () => ({ ...asset, ...change }));
    await assert.rejects(deletePhoto(photo));
  }
  assert.equal(remove.mock.callCount(), 0);
  lookup.mock.mockImplementation(async () => asset);
  await retireImage(photo);
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual(remove.mock.calls[0].arguments[0], [photo.imageAssetId]);
});

test('provider errors are sanitized and never trigger local storage fallback', async (t) => {
  t.mock.method(cloudinary.uploader, 'upload_stream', (_options, callback) => {
    callback({ http_code: 403, message: 'private provider details' });
    return new PassThrough();
  });
  await assert.rejects(
    saveImage({ buffer: png, mimetype: 'image/png' }),
    (error) => error.status === 502 && !error.message.includes('private provider details'),
  );
});

test('folder setup is explicit, scoped to the app key and idempotent', async (t) => {
  const writes = [];
  const folders = [{ path: 'unrelated', external_id: 'other' }];
  const shared = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname.slice('/v1_1/isolated-test/'.length);
    if (options.method === 'GET' && path === 'folders') return Response.json({ folders });
    if (options.method === 'GET' && path === 'folder_operations/invite/target')
      return Response.json({ shared_with: shared });
    writes.push(path);
    if (path === 'folders/smart-canteen') {
      folders.push({ path: 'smart-canteen', external_id: 'target' });
    } else {
      const data = JSON.parse(options.body);
      assert.equal(data.operation, 'add');
      assert.ok(
        data.principal.type === 'apiKey' && data.principal.id === process.env.CLOUDINARY_API_KEY,
      );
      assert.deepEqual(data.roles, ['cld::role::folder::manager']);
      shared.push({ ...data.principal, roles: [{ id: data.roles[0] }] });
    }
    return Response.json({});
  });
  await assert.rejects(checkCloudinary('--test-upload'), /not shared/);
  assert.equal(writes.length, 0);
  await checkCloudinary('--grant-manager');
  await checkCloudinary('--grant-manager');
  await checkCloudinary();
  assert.deepEqual(writes, ['folders/smart-canteen', 'folder_operations/invite/target']);
});
