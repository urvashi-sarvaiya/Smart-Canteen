import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import QRCode from 'qrcode';

const origin = 'https://canteen.example.org';
const secret = () => randomBytes(48).toString('hex');
let database, service, base;

test.beforeAll(async () => {
  database = await MongoMemoryServer.create();
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  base = 'http://127.0.0.1:' + port;

  // Run the same entry point as Render with an isolated database and no .env loader.
  service = spawn(process.execPath, ['server/src/server.js'], {
    windowsHide: true,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      RENDER: 'true',
      RENDER_EXTERNAL_URL: origin,
      CLIENT_ORIGIN: '',
      MONGODB_URI: database.getUri('render_test'),
      JWT_SECRET: secret(),
      GOOGLE_CLIENT_ID: 'render-test.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: secret(),
      GOOGLE_REDIRECT_URI: '',
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
    },
    stdio: 'ignore',
  });
  await expect
    .poll(
      async () => {
        if (service.exitCode !== null) throw new Error('Production service exited during startup.');
        return fetch(base + '/api/health')
          .then((r) => r.status)
          .catch(() => 0);
      },
      { timeout: 20000 },
    )
    .toBe(200);
});

test.afterAll(async () => {
  if (service && service.exitCode === null && service.signalCode === null) {
    const stopped = once(service, 'exit');
    service.kill('SIGTERM');
    await stopped;
  }
  await database?.stop();
});

test('production serves React, static assets, JSON and browser deep links on one port', async ({
  page,
  request,
}) => {
  const health = await request.get(base + '/api/health');
  expect(await health.json()).toEqual({ status: 'ok', database: 'connected' });
  expect(health.headers()['cache-control']).toContain('no-store');
  const index = await request.get(base + '/');
  const html = await index.text();
  expect(index.headers()['content-security-policy']).toContain('https://res.cloudinary.com');
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  const bundle = await request.get(base + script);
  expect(bundle.headers()['content-type']).toContain('javascript');
  expect(bundle.headers()['cache-control']).toContain('immutable');
  for (const path of ['/menu?source=qr', '/admin/orders/123', '/complete-profile', '/orders/123']) {
    const result = await request.get(base + path, { headers: { Accept: 'text/html' } });
    expect(await result.text()).toBe(html);
  }
  for (const path of ['/api', '/api/unknown', '/assets/missing.js', '/missing.png']) {
    const missing = await request.get(base + path, { headers: { Accept: 'text/html' } });
    expect(missing.status()).toBe(404);
    expect(missing.headers()['content-type']).toContain('application/json');
  }
  const menuResponse = page.waitForResponse((r) => r.url() === base + '/api/menu');
  await page.goto(base + '/menu');
  expect((await menuResponse).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Food menu' })).toBeVisible();
  await page.goto(base + '/admin/orders');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  const qr = await request.get(base + '/api/menu-qr.png');
  const expected = await QRCode.toBuffer(origin + '/menu?source=qr', {
    width: 640,
    margin: 4,
    errorCorrectionLevel: 'M',
  });
  expect((await qr.body()).equals(expected)).toBe(true);
});

test('production uses the public OAuth callback and sets secure same-origin login cookies', async () => {
  const google = await fetch(base + '/api/auth/google', { redirect: 'manual' });
  expect(google.status).toBe(302);
  const target = new URL(google.headers.get('location'));
  expect(target.origin).toBe('https://accounts.google.com');
  expect(target.searchParams.get('redirect_uri')).toBe(origin + '/api/auth/google/callback');
  const credentials = { email: 'render@college.example', password: randomBytes(24).toString('hex') };
  const post = (path, data, source = origin) =>
    fetch(base + '/api/auth/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: source, 'X-Forwarded-Proto': 'https' },
      body: JSON.stringify(data),
    });
  const registration = await post('register', {
    ...credentials,
    name: 'Render Test',
    phoneNumber: '+12025550100',
    collegeId: 'render',
    customerType: 'Student',
  });
  expect(registration.status).toBe(201);
  expect((await post('login', credentials, 'https://other.example.org')).status).toBe(403);
  const login = await post('login', credentials);
  expect(login.status).toBe(200);
  const cookie = login.headers.get('set-cookie');
  expect(cookie.startsWith('__Host-session=')).toBe(true);
  for (const flag of ['HttpOnly', 'Secure', 'Path=/', 'SameSite=Lax'])
    expect(cookie.includes(flag)).toBe(true);
  expect(cookie.includes('Domain=')).toBe(false);
});
