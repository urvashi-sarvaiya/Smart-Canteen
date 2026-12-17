import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import sharp from 'sharp';
import { Category, FoodItem, User, Order, Review } from '../src/models/index.js';
import { seedMenu } from '../scripts/seed-menu.js';
import { groups, menu } from '../scripts/menu/catalogue.js';

let database;
before(async () => {
  database = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(database.getUri('seed_test'));
  await Promise.all([Category.init(), FoodItem.init()]);
});
after(async () => {
  await mongoose.disconnect();
  await database?.stop();
});

test('dry run validates the full menu without writing or contacting Cloudinary', async () => {
  const result = await seedMenu({ dryRun: true, check: assert.fail, upload: assert.fail });
  assert.equal(result.newCategories, 8);
  assert.equal(result.newItems, 48);
  assert.equal(await Category.countDocuments(), 0);
  assert.equal(await FoodItem.countDocuments(), 0);
  assert.equal(new Set(menu.map((item) => item.name.toLowerCase())).size, 48);
  for (const dishes of Object.values(groups)) assert.equal(dishes.length, 6);
});

test('preserves existing records, disabled groups and archived dishes across repeats', async () => {
  const breakfast = await Category.create({ name: 'BREAKFAST' });
  await Category.create({ name: 'Desserts', isActive: false });
  const custom = await FoodItem.create({
    name: 'Batata  Poha',
    category: breakfast.id,
    pricePaise: 900,
    foodType: 'Veg',
    stockQuantity: 0,
  });
  await FoodItem.create({
    name: 'vada pav',
    category: breakfast.id,
    pricePaise: 1100,
    foodType: 'Veg',
    isDeleted: true,
  });
  const first = await seedMenu({
    check: async () => {
      throw new Error('denied');
    },
    upload: assert.fail,
  });
  assert.equal(first.newCategories, 6);
  assert.equal(first.newItems, 40);
  assert.equal(first.uploads, 0);
  const photos = await FoodItem.find({ image: { $exists: true } }).populate('category');
  for (const food of photos) {
    assert.equal(food.foodType, 'Veg');
    assert.ok(food.pricePaise >= 1200 && food.pricePaise <= 9500);
    assert.ok(food.preparationTimeMinutes > 0 && food.stockQuantity > 0 && food.isAvailable);
    assert.ok(food.ingredients.length && food.nutrition.caloriesKcal > 0);
    assert.notEqual(food.category.name, 'Desserts');
    if (food.image.startsWith('/food/')) assert.notEqual(food.image, '/food/5.webp');
    else
      assert.equal(
        (await sharp(Buffer.from(food.image.split(',')[1], 'base64')).metadata()).format,
        'webp',
      );
  }
  assert.deepEqual(await FoodItem.findById(custom.id).lean(), custom.toObject());
  await FoodItem.updateOne(
    { name: 'Masala Dosa' },
    { name: 'House Dosa', stockQuantity: 0, pricePaise: 5100, isDeleted: true },
  );
  const snapshot = async () => [await Category.find().lean(), await FoodItem.find().lean()];
  const saved = await snapshot();
  const repeat = await seedMenu({ check: assert.fail, upload: assert.fail });
  assert.equal(repeat.newCategories, 0);
  assert.equal(repeat.newItems, 0);
  assert.deepEqual(await snapshot(), saved);
  for (const model of [Order, Review, User]) assert.equal(await model.countDocuments(), 0);
});

test('uploads eligible bundled photos once with their ownership metadata', async () => {
  await Category.updateOne({ name: 'Desserts' }, { isActive: true });
  let uploads = 0;
  const result = await seedMenu({
    check: async () => {},
    upload: async (buffer) => {
      uploads++;
      assert.equal((await sharp(buffer).metadata()).format, 'webp');
      return {
        image: 'https://example.org/dessert.webp',
        imageKey: 'test-photo',
        imageAssetId: 'test-asset',
      };
    },
  });
  assert.equal(result.newItems, 6);
  assert.equal(uploads, 1);
  const dessert = await FoodItem.findOne({ name: 'Brownie Sundae' });
  assert.equal(dessert.imageKey, 'test-photo');
  assert.equal(dessert.imageAssetId, 'test-asset');
  assert.ok(dessert.isFeatured);
  assert.equal((await seedMenu()).newItems, 0);
});
