import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import express from 'express';
import sharp from 'sharp';
import { seedDemo } from '../server/scripts/seed-demo.js';
import { User } from '../server/src/models/index.js';
import { simulatedGoogle } from '../server/test-support/google.js';

let database, server, url;
const password = randomBytes(24).toString('hex');
test.beforeAll(async () => {
  database = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const web = express();
  server = createServer(web).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
  Object.assign(process.env, {
    NODE_ENV: 'development',
    LOCAL_DEMO: 'true',
    MONGODB_URI: database.getUri('smart_canteen_demo'),
    JWT_SECRET: randomBytes(48).toString('hex'),
    CLIENT_ORIGIN: url,
    GOOGLE_CLIENT_ID: 'browser-test.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: randomBytes(32).toString('hex'),
    GOOGLE_REDIRECT_URI: url + '/api/auth/google/callback',
    CLOUDINARY_CLOUD_NAME: '',
  });
  const { connectDatabase } = await import('../server/src/config/database.js');
  await connectDatabase();
  await seedDemo();
  const passwordHash = await bcrypt.hash(password, 10);
  await User.create([
    {
      name: 'Test Customer',
      email: 'buyer@test.example',
      customerType: 'Teacher',
      phoneNumber: '+12025550100',
      collegeId: 'TC-15',
      passwordHash,
    },
    {
      name: 'Test Admin',
      email: 'manager@test.example',
      role: 'Admin',
      passwordHash,
    },
  ]);
  const { app } = await import('../server/src/app.js');
  const { googleClient } = await import('../server/src/auth/google.js');
  const issueGoogleCode = simulatedGoogle(googleClient);
  googleClient.endpoints.oauth2AuthBaseUrl = new URL('/test-consent', url);
  web.get('/test-consent', (req, res) => {
    const query = new URL(req.url, url).searchParams;
    const callback = new URL(process.env.GOOGLE_REDIRECT_URI);
    callback.searchParams.set('state', query.get('state'));
    const link = (label, response) => {
      const target = new URL(callback);
      for (const [key, value] of Object.entries(response)) target.searchParams.set(key, value);
      return '<a href="' + target.href + '">' + label + '</a>';
    };
    const code = issueGoogleCode(query, {
      sub: 'test-student',
      name: 'Aditi Test',
      email: 'aditi@test.example',
    });
    const conflict = issueGoogleCode(query, { sub: 'other-account', email: 'manager@test.example' });
    res.send(
      link('Allow', { code }) +
        link('Cancel', { error: 'access_denied' }) +
        link('Existing login', { code: conflict }),
    );
  });
  web.use((req, res, next) => (req.path.startsWith('/api/') ? app(req, res, next) : next()));
  web.use(express.static('client/dist'));
  web.get('/{*path}', (_req, res) => res.sendFile('client/dist/index.html', { root: process.cwd() }));
});
test.afterAll(async () => {
  server?.close();
  await mongoose.disconnect();
  await database?.stop();
});
async function fits(page) {
  const overflow = await page.evaluate(() =>
    Array.from(document.querySelectorAll('body *'))
      .filter(
        (el) => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.categories,.tabs'),
      )
      .map((el) => el.tagName + '.' + el.className)
      .slice(0, 8),
  );
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, page.url() + ' ' + overflow.join(',')).toBeLessThanOrEqual(page.viewportSize().width);
}
async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'test-results/' + name + '.png', animations: 'disabled' });
}
async function login(page, account, credential = password) {
  if (!page.url().endsWith('/login')) await page.goto(url + '/login');
  await page.getByLabel('Email address').fill(account + '@test.example');
  await page.getByLabel('Password', { exact: true }).fill(credential);
  const loggedIn = page.waitForResponse((r) => r.url().endsWith('/auth/login'), { timeout: 5000 });
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  expect((await loggedIn).status()).toBe(200);
}

test('Google registration, profile completion, logout and returning sign-in', async ({ page }) => {
  await page.goto(url + '/register');
  const google = page.getByRole('link', { name: 'Continue with Google' });
  await expect(google).toHaveAttribute('href', '/api/auth/google');
  await google.click();
  await page.getByText('Allow', { exact: true }).click();
  await expect(page).toHaveURL(url + '/complete-profile');
  await expect(page.getByLabel('Full name')).toHaveValue('Aditi Test');
  await expect(page.getByText('aditi@test.example')).toBeVisible();
  await expect(page.getByLabel('Password')).toHaveCount(0);
  expect((await page.request.get(url + '/api/auth/me')).status()).toBe(401);
  await page.getByLabel('Phone number').fill('+12025550101');
  await page.getByLabel('College ID').fill('GOOGLE-001');
  await page.getByLabel('Customer type').selectOption('Staff');
  await page.getByRole('button', { name: 'Complete registration' }).click();
  await page.getByRole('link', { name: 'Aditi', exact: true }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByText('Signed out')).toBeVisible();
  await page.goto(url + '/login');
  await google.click();
  await page.getByText('Allow', { exact: true }).click();
  await expect(page).toHaveURL(url + '/profile');
  await expect(page.getByLabel('Full name')).toHaveValue('Aditi Test');
  expect((await page.request.get(url + '/api/admin/me')).status()).toBe(403);
  expect(await User.countDocuments({ 'google.sub': 'test-student', role: 'Customer' })).toBe(1);
});

test('cancelled, conflicting and expired Google sign-ins return to safe screens', async ({ page }) => {
  await page.goto(url + '/login');
  const google = page.getByRole('link', { name: 'Continue with Google' });
  await google.click();
  await page.getByText('Cancel', { exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('cancelled');
  await google.click();
  await page.getByText('Existing login', { exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('different sign-in method');
  await expect(page).toHaveURL(url + '/login?google=conflict');
  expect((await page.request.get(url + '/api/auth/me')).status()).toBe(401);
  await page.goto(url + '/complete-profile');
  await expect(page.getByRole('alert')).toContainText('Sign in with Google');
  await expect(page.getByRole('button', { name: 'Complete registration' })).toHaveCount(0);
});

test('registration, immediate login, profile, complaint and sign-out', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + '/register');
  await page.getByLabel('Full name').fill('Riya Test');
  await page.getByLabel('Email address').fill('riya@test.example');
  await page.getByLabel(/Password ·/).fill(password);
  await page.getByLabel('Phone number').fill('+12025550101');
  await page.getByLabel('College ID').fill('E2E-001');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(url + '/login');
  await expect(page.getByLabel('Email address')).toHaveValue('riya@test.example');
  await expect(page.getByText(/forgot password|verify email|email code/i)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await login(page, 'riya');
  await page.getByRole('link', { name: 'Riya', exact: true }).click();
  await page.getByLabel('Full name').fill('Riya Shah');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await page.getByText('Contact & support').click();
  await page.getByLabel('Subject').fill('Support request');
  await page.getByLabel('Description').fill('Please check the pickup sign.');
  await page.getByRole('button', { name: 'Submit complaint' }).click();
  await expect(page.getByText('Complaint submitted')).toBeVisible();
  await expect(page.getByText('Open', { exact: true })).toBeVisible();
  const manager = await browser.newPage();
  try {
    await login(manager, 'manager');
    await manager.goto(url + '/admin/complaints');
    await manager.getByRole('button', { name: 'Mark resolved' }).click();
    await manager.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(manager.getByText(/Resolved ·/)).toBeVisible();
    await page.reload();
    await expect(page.getByText('Resolved', { exact: true })).toBeVisible();
  } finally {
    await manager.close();
  }
  await page.goto(url + '/profile');
  await expect(page.getByLabel('Full name')).toHaveValue('Riya Shah');
  const changed = randomBytes(24).toString('hex');
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel(/New password/).fill(changed);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page).toHaveURL(url + '/login');
  await login(page, 'riya', changed);
  await page.getByRole('link', { name: 'Riya', exact: true }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByText('Signed out')).toBeVisible();
});

async function checkPhoto(locator) {
  const photo = locator.locator('img.photo').first();
  await photo.scrollIntoViewIfNeeded();
  await photo.evaluate((img) => img.decode());
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute('alt', /\S/);
}

test('desktop and mobile menu, autocomplete, categories, details and guest tracking', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.name));
  for (const [width, height] of [
    [1440, 1050],
    [390, 844],
    [320, 750],
    [768, 950],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await expect(page.getByRole('heading', { name: /Good food/ })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await fits(page);
    await shot(page, 'home-' + width);
    for (const heading of ['Popular right now', 'Top rated']) {
      await checkPhoto(page.locator('section').filter({ hasText: heading }));
    }
    await page.getByText('Explore menu').click();
    await page.getByLabel('Search food').fill('paneer');
    await expect(page.locator('.foodCard')).toHaveCount(1);
    await checkPhoto(page.locator('.foodCard'));
    await page.locator('.suggest a').first().click();
    await expect(page.getByText('Ingredients')).toBeVisible();
    await checkPhoto(page.locator('.detailPhoto'));
    await expect(page.locator('.detailPhoto img')).toHaveJSProperty('naturalWidth', 1200);
    await fits(page);
    await page.goto(url + '/track');
    await expect(page.getByLabel('Pickup code')).toBeVisible();
    await fits(page);
  }
  expect(errors).toEqual([]);
});
test('keyboard search opens a dish even when its image fails', async ({ page }) => {
  await page.route('**/api/menu', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const item of json.items) item.image = '/missing-photo.webp';
    await route.fulfill({ response, json });
  });
  await page.goto(url + '/menu');
  const search = page.getByLabel('Search food');
  await search.fill('paneer');
  const suggestion = page.locator('.suggest a').first();
  await expect(suggestion).toBeVisible();
  await search.press('Tab');
  await expect(suggestion).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();
  await expect(suggestion).toBeHidden();
  await search.press('Backspace');
  await search.press('Tab');
  await expect(suggestion).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Ingredients')).toBeVisible();
  await expect(page.locator('.detailPhoto').getByRole('img', { name: /Photo unavailable/ })).toBeVisible();
});

test('mobile customer checkout, persistent wishlist, order tracking and cancellation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + '/menu?source=qr');
  await page.locator('.foodCard').first().getByRole('button', { name: 'Add' }).click();
  await expect(page.getByLabel('Email address')).toBeVisible();
  await login(page, 'buyer');
  await expect(page.getByRole('heading', { name: 'Food menu' })).toBeVisible();
  const card = page.locator('.foodCard').first();
  await card.getByLabel('Save to wishlist').click();
  await expect(card.getByLabel('Remove from wishlist')).toBeVisible();
  await card.getByRole('button', { name: 'Add' }).click();
  await expect(card.getByLabel('Increase quantity')).toBeVisible();
  await page.reload();
  await expect(card.getByLabel('Remove from wishlist')).toBeVisible();
  await page.goto(url + '/wishlist');
  await checkPhoto(page.locator('.foodCard'));
  await page.getByLabel('Cart', { exact: true }).click();
  await checkPhoto(page.locator('.line'));
  await page.getByRole('button', { name: 'Checkout' }).click();
  await fits(page);
  await page.getByRole('button', { name: 'Review order' }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText('Order placed')).toBeVisible();
  await expect(page.getByText(/ · QR/)).toBeVisible();
  await checkPhoto(page.locator('.line'));
  await fits(page);
  await page.getByText('Cancel order').click();
  await page.getByText('Yes, cancel').click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 750 });
  await page.getByRole('button', { name: /Order notifications/ }).click();
  const updates = page.getByRole('region', { name: 'Order updates' });
  await expect(updates.getByRole('link').first()).toContainText('Cancelled');
  await fits(page);
});

test('menu combines category, diet, price, availability, ingredient search and sorting', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url + '/menu');
  const dishes = page.locator('.foodCard h3');
  await expect(dishes).toHaveCount(12);
  const { items } = await (await page.request.get(url + '/api/menu')).json();
  const sorts = {
    low: (a, b) => a.pricePaise - b.pricePaise,
    high: (a, b) => b.pricePaise - a.pricePaise,
    popular: (a, b) => b.sold - a.sold || b.rating - a.rating,
    rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
    newest: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  };
  for (const [option, compare] of Object.entries(sorts)) {
    await page.getByLabel('Sort', { exact: true }).selectOption(option);
    await expect(dishes).toHaveText([...items].sort(compare).map((i) => i.name));
  }
  await page.getByRole('button', { name: 'Meals' }).click();
  await page.getByLabel('Diet', { exact: true }).selectOption('Non-Veg');
  await page.getByLabel('Available', { exact: true }).check();
  await page.getByLabel('Maximum price').fill('140');
  await page.getByLabel('Search food').fill('basmati');
  await page.getByLabel('Search food').press('Escape');
  await expect(dishes).toHaveText(['Chicken Biryani']);
  await page.getByLabel('Maximum price').fill('139');
  await expect(page.getByText('No matching dishes')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(dishes).toHaveCount(12);
  await fits(page);
});

test('Admin manages categories, holidays and publication from a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page, 'manager');
  await page.goto(url + '/admin/categories');
  await page.getByRole('button', { name: 'New category' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Audit category');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const row = page.locator('.row').filter({ hasText: 'Audit category' });
  await expect(row).toBeVisible();
  await row.getByText('Edit').click();
  await page.getByLabel('Active', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row.getByText('Hidden')).toBeVisible();
  await row.getByText('Delete').click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(row).toHaveCount(0);
  await page.goto(url + '/admin/hours');
  await page.getByLabel('Holiday date').fill('2090-01-02');
  await page.getByRole('button', { name: 'Add date' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  await page.goto(url + '/support');
  await expect(page.getByText(/Holidays.*2090-01-02/)).toBeVisible();
  await page.goto(url + '/admin/announcements');
  await page.getByText('New notice').click();
  await page.getByLabel('Title').fill('Lunch at noon');
  await page.getByLabel('Content').fill('Pickup counter 2');
  await page.getByLabel('Published').check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lunch at noon' })).toBeVisible();
  await page.goto(url);
  await expect(page.locator('.notice')).toContainText('Lunch at noon');
  await page.getByLabel('Next announcement').click();
  await expect(page.locator('.notice')).not.toContainText('Lunch at noon');
  await fits(page);
});

test('checkout edits and a concurrent Admin price change require a fresh confirmation', async ({
  page,
  browser,
}) => {
  const manager = await browser.newPage();
  try {
    await login(manager, 'manager');
    await manager.goto(url + '/admin/food');
    await manager.getByText('Add dish').click();
    await manager.getByLabel('Food name').fill('Audit special');
    await manager.getByLabel(/Price/).fill('40.50');
    await manager.getByLabel('Manual stock').fill('4');
    await manager.getByRole('button', { name: 'Save dish' }).click();
    const row = manager.locator('.row').filter({ hasText: 'Audit special' });
    await expect(row).toBeVisible();
    await login(page, 'buyer');
    await page.goto(url + '/menu');
    const card = page.locator('.foodCard').filter({ hasText: 'Audit special' });
    await card.getByRole('button', { name: 'Add' }).click();
    await expect(card.getByLabel('Increase quantity')).toBeVisible();
    await page.getByLabel('Cart', { exact: true }).click();
    const checkout = page.getByRole('button', { name: 'Checkout', exact: true });
    const review = page.getByRole('button', { name: 'Review order' });
    await checkout.click();
    await page.getByLabel(/Order notes/).fill('No sugar');
    await review.click();
    await page.getByRole('link', { name: 'Edit cart' }).click();
    await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
    await page.getByLabel('Increase quantity').click();
    await expect(page.locator('.summary h2')).toHaveText('₹81');
    await checkout.click();
    await expect(page.getByLabel(/Order notes/)).toHaveValue('No sugar');
    await review.click();
    await row.getByText('Edit').click();
    await manager.getByLabel(/Price/).fill('42');
    await manager.getByRole('button', { name: 'Save dish' }).click();
    await expect(row).toContainText('₹42');
    const attempt = page.waitForResponse(
      (r) => r.url().endsWith('/customer/orders') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Place order' }).click();
    expect((await attempt).status()).toBe(409);
    await expect(page.locator('.summary h2')).toHaveText('₹84');
    await page.getByLabel('Remove Audit special').click();
    await expect(page.getByText('Your cart is empty')).toBeVisible();
    await row.getByText('Archive').click();
    await manager.getByRole('button', { name: 'Confirm' }).click();
    await expect(row).toContainText('Archived');
    await page.goto(url + '/menu');
    await expect(page.locator('.foodCard').first()).toBeVisible();
    await expect(card).toHaveCount(0);
  } finally {
    await manager.close();
  }
});
test('Admin dashboard and every management page at desktop and phone widths', async ({ page }) => {
  await login(page, 'manager');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await shot(page, 'dashboard');
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '',
      'orders',
      'food',
      'categories',
      'customers',
      'reports',
      'announcements',
      'reviews',
      'complaints',
      'hours',
      'settings',
    ]) {
      await page.goto(url + '/admin/' + path);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('.skeleton')).toHaveCount(0);
      await expect(page.getByText('Try again')).toHaveCount(0);
      if (path === '' || path === 'food') await checkPhoto(page.locator('.row'));
      await fits(page);
    }
  }
});

test('Admin photos render on the dashboard and customer menu through replacement and removal', async ({
  page,
  browser,
}) => {
  await login(page, 'manager');
  const dish = 'Paneer Tikka Roll';
  const guest = await browser.newPage();
  const row = page.locator('.row').filter({ hasText: dish });
  const dashboardPhoto = page.getByRole('img', { name: dish, exact: true }).first();
  const customerPhoto = guest.locator('.foodCard').getByRole('img', { name: dish, exact: true });
  async function editPhoto(color) {
    await page.goto(url + '/admin/food');
    await row.getByRole('button', { name: 'Edit' }).click();
    if (color) {
      const buffer = await sharp({ create: { width: 80, height: 60, channels: 3, background: color } })
        .png()
        .toBuffer();
      await page
        .getByLabel(/New photo/)
        .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer });
    } else await page.getByLabel('Remove current photo').check();
    const saved = page.waitForResponse((r) => r.url().endsWith('/image'));
    await page.getByRole('button', { name: 'Save dish' }).click();
    const response = await saved;
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.warning).toBeUndefined();
    await expect(row).toBeVisible();
    await page.goto(url + '/admin');
    await guest.goto(url + '/menu');
    await expect(guest.getByText(dish, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Best sellers' })).toBeVisible();
    for (const image of [dashboardPhoto, customerPhoto]) {
      if (color) {
        await expect(image).toHaveAttribute('src', data.image);
        await expect.poll(() => image.evaluate((node) => node.naturalWidth)).toBe(80);
      } else await expect(image).toHaveCount(0);
    }
    return data.image;
  }
  try {
    const initial = await editPhoto('orange');
    expect(await editPhoto('green')).not.toBe(initial);
    await editPhoto(null);
  } finally {
    await guest.close();
  }
});

test('an open cart follows saved hours and holidays without a manual reload', async ({
  page,
  browser,
}) => {
  const manager = await browser.newPage();
  await login(manager, 'manager');
  const settings = await (await manager.request.get(url + '/api/admin/settings')).json();
  const { weeklyHours, holidays, pickupLocation } = settings;
  const original = {
    weeklyHours,
    holidays,
    pickupLocation,
    supportEmail: settings.supportEmail || '',
    supportPhone: settings.supportPhone || '',
  };
  const update = async (changes) => {
    const response = await manager.request.put(url + '/api/admin/settings', {
      data: { ...original, ...changes },
    });
    expect(response.status()).toBe(200);
  };
  const menu = async () => (await (await manager.request.get(url + '/api/menu')).json()).canteen;
  const { day, date } = await menu();
  try {
    await update({ weeklyHours: { ...weeklyHours, [day]: null } });
    await login(page, 'buyer');
    await page.getByText('Explore menu').click();
    const dish = page.locator('.foodCard').first();
    await dish.getByRole('button', { name: 'Add' }).click();
    await expect(dish.getByLabel('Increase quantity')).toBeVisible();
    await page.getByLabel('Cart', { exact: true }).click();
    const checkout = page.getByRole('button', { name: 'Checkout' });
    await expect(checkout).toBeDisabled();
    await expect(page.getByText('Ordering is closed right now.')).toBeVisible();
    await update({});
    expect((await menu()).open).toBe(true);
    await expect(checkout).toBeEnabled({ timeout: 5000 });
    await checkout.click();
    await page.getByRole('button', { name: 'Review order' }).click();
    const place = page.getByRole('button', { name: 'Place order' });
    await expect(place).toBeEnabled();
    await update({ holidays: [...holidays, date] });
    expect((await menu()).open).toBe(false);
    await expect(place).toBeDisabled({ timeout: 5000 });
    await update({});
    await expect(place).toBeEnabled({ timeout: 5000 });
    await page.getByLabel('Cart', { exact: true }).click();
    await page
      .getByRole('button', { name: /^Remove / })
      .first()
      .click();
    await expect(page.getByText('Your cart is empty')).toBeVisible();
  } finally {
    await update({});
    await manager.close();
  }
});

test('customer and manager complete a paid pickup and review it', async ({ page, browser }) => {
  await login(page, 'buyer');
  await page.getByText('Explore menu').click();
  const dish = page.locator('.foodCard').first();
  await dish.getByRole('button', { name: 'Add' }).click();
  await expect(dish.getByLabel('Increase quantity')).toBeVisible();
  await page.getByLabel('Cart', { exact: true }).click();
  await page.getByRole('button', { name: 'Checkout' }).click();
  await page.getByLabel('Pay at counter').selectOption('UPI');
  await page.getByRole('button', { name: 'Review order' }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText('Order placed')).toBeVisible();
  const manager = await browser.newPage();
  try {
    await login(manager, 'manager');
    await manager.getByText('Manage orders').click();
    await manager.locator('a.order').filter({ hasText: 'Pending' }).first().click();
    for (const name of [
      'Mark Accepted',
      'Mark Preparing',
      'Mark Ready',
      'Confirm payment received',
      'Mark Collected',
      'Mark Completed',
    ]) {
      await manager.getByRole('button', { name, exact: true }).click();
      if (name === 'Mark Ready') await expect(page.locator('.badge')).toHaveText('Ready');
      if (name === 'Confirm payment received')
        await expect(page.getByText('UPI at counter · Paid')).toBeVisible();
    }
    await expect(manager.locator('.badge')).toHaveText('Completed');
    await expect(page.locator('.badge')).toHaveText('Completed');
    const bell = page.getByRole('button', { name: /Order notifications/ });
    await bell.click();
    const updates = page.getByRole('region', { name: 'Order updates' });
    await expect(updates.getByRole('link').first()).toContainText('Completed');
    await updates.getByRole('button', { name: 'Mark all read' }).click();
    await expect(bell).toHaveAccessibleName('Order notifications, 0 unread');
    await page.reload();
    await bell.click();
    await expect(updates.getByRole('link').first()).toContainText('Completed');
    await expect(bell).toHaveAccessibleName('Order notifications, 0 unread');
    await updates.getByRole('link').first().click();
    await page.getByLabel('Your review').fill('Fresh and tasty.');
    await page.getByText('Save review').click();
    await expect(page.getByText('Fresh and tasty.')).toBeVisible();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByLabel('Stars').selectOption('4');
    await page.getByLabel('Your review').fill('Great pickup');
    await page.getByText('Save review').click();
    await expect(page.getByText('Great pickup')).toBeVisible();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page.getByLabel('Your review')).toBeVisible();
  } finally {
    await manager.close();
  }
});

test('cross-time-zone announcement scheduling uses IST and respects publication windows', async ({
  browser,
}) => {
  const page = await browser.newPage({ timezoneId: 'UTC' });
  try {
    await login(page, 'manager');
    await page.goto(url + '/admin/announcements');
    await page.getByText('New notice').click();
    await page.getByLabel('Title').fill('Scheduled audit notice');
    await page.getByLabel('Content').fill('Counter opens early');
    await page.getByLabel(/Start \(IST\)/).fill('2090-01-01T08:00');
    await page.getByLabel(/End \(IST\)/).fill('2090-01-01T10:00');
    await page.getByLabel('Published').check();
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/announcements') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const notice = await (await saved).json();
    expect(notice.startsAt).toBe('2090-01-01T02:30:00.000Z');
    expect(notice.endsAt).toBe('2090-01-01T04:30:00.000Z');
    const notices = (await (await page.request.get(url + '/api/menu')).json()).announcements;
    expect(notices.some((n) => n._id === notice._id)).toBe(false);
    await page.getByText('Scheduled audit notice').locator('..').getByText('Edit').click();
    await expect(page.getByLabel(/Start \(IST\)/)).toHaveValue('2090-01-01T08:00');
  } finally {
    await page.close();
  }
});

test('QR checkout, guest tracking, then a website cash pickup in the same tab with CSV export', async ({
  page,
  browser,
}) => {
  await login(page, 'buyer');
  await page.goto(url + '/admin');
  await expect(page.getByText('Access restricted')).toBeVisible();
  const manager = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const guest = await browser.newPage();
  async function checkout(path) {
    await page.goto(url + path);
    const dish = page.locator('.foodCard').first();
    await dish.getByRole('button', { name: 'Add' }).click();
    await expect(dish.getByLabel('Increase quantity')).toBeVisible();
    await page.getByLabel('Cart', { exact: true }).click();
    await expect(page.getByText(/Estimated wait/)).toBeVisible();
    await page.getByRole('button', { name: 'Checkout' }).click();
    await page.getByLabel('Pay at counter').selectOption('Cash');
    await page.getByRole('button', { name: 'Review order' }).click();
    const result = page.waitForResponse(
      (r) => r.url().endsWith('/customer/orders') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page.getByText('Order placed')).toBeVisible();
    return (await result).json();
  }
  try {
    const qr = await checkout('/menu?source=qr');
    expect(qr.orderSource).toBe('QR');
    await guest.goto(url + '/track');
    await guest.getByLabel('Order token').fill(String(qr.token).padStart(3, '0'));
    await guest.getByLabel('Pickup code').fill(qr.pickupCode);
    await guest.getByRole('button', { name: 'Track order', exact: true }).click();
    await expect(guest.locator('.badge')).toHaveText('Pending');
    await page.getByText('Cancel order').click();
    await page.getByText('Yes, cancel').click();
    await expect(page.locator('.badge')).toHaveText('Cancelled');
    await guest.getByText('Refresh status').click();
    await expect(guest.locator('.badge')).toHaveText('Cancelled');
    const cash = await checkout('/menu');
    expect(cash.token).toBe(qr.token + 1);
    expect(cash.orderSource).toBe('Website');
    await login(manager, 'manager');
    await manager.getByText('Manage orders').click();
    await manager.getByLabel('Token or name').fill('#' + String(cash.token).padStart(3, '0'));
    await manager.getByLabel('Order source').selectOption('Website');
    await manager.getByLabel('Order status').selectOption('Pending');
    await manager.getByRole('button', { name: 'Filter', exact: true }).click();
    await expect(manager.locator('a.order')).toHaveCount(1);
    await manager.locator('a.order').click();
    await expect(manager.getByText(/Estimated wait/)).toBeVisible();
    await fits(manager);
    for (const action of [
      'Mark Accepted',
      'Mark Preparing',
      'Mark Ready',
      'Confirm payment received',
      'Mark Collected',
      'Mark Completed',
    ]) {
      await manager.getByRole('button', { name: action, exact: true }).click();
    }
    await expect(page.locator('.badge')).toHaveText('Completed');
    await expect(page.getByText('Cash at counter · Paid')).toBeVisible();
    await manager.goto(url + '/admin/reports');
    const download = manager.waitForEvent('download');
    await manager.getByText('Export CSV').click();
    const csv = await readFile(await (await download).path(), 'utf8');
    expect(
      csv
        .split('\r\n')
        .some(
          (line) =>
            line.startsWith('"' + cash.token + '",') &&
            line.includes(
              '"Completed","Cash","Paid","' + (cash.totalAmountPaise / 100).toFixed(2) + '"',
            ),
        ),
    ).toBe(true);
  } finally {
    await manager.close();
    await guest.close();
  }
});
