import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

// This test file runs in its own Node process. No real credentials or DB are needed.
process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = '';
process.env.MONGODB_URI = '';

test('production requires database configuration and persistent signing material', async () => {
  await assert.rejects(import('../src/config/env.js?missing-db'), /MONGODB_URI/);
  await assert.rejects(import('../src/config/auth.js?missing-key'), /JWT_SECRET/);
});

test('production session and OAuth cookies are host-only, secure and time-limited', async () => {
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  const { startSession, setCookie, clearCookie } = await import('../src/auth/session.js');
  const issued = [];
  const cleared = [];
  const response = {
    cookie(name, value, options) {
      assert.ok(value);
      issued.push({ name, options });
    },
    clearCookie(name, options) {
      cleared.push({ name, options });
    },
  };
  startSession(response, { id: 'customer', sessionVersion: 1 });
  for (const purpose of ['google-state', 'google-profile']) setCookie(response, purpose, {}, 600);
  for (const purpose of ['session', 'google-state', 'google-profile']) clearCookie(response, purpose);
  assert.deepEqual(
    issued.map((c) => c.name),
    ['__Host-session', '__Host-google-state', '__Host-google-profile'],
  );
  assert.deepEqual(
    cleared.map((c) => c.name),
    issued.map((c) => c.name),
  );
  assert.deepEqual(
    issued.map((c) => c.options.maxAge),
    [28800000, 600000, 600000],
  );
  for (const { options } of [...issued, ...cleared]) {
    assert.equal(options.httpOnly, true);
    assert.equal(options.secure, true);
    assert.equal(options.path, '/');
    assert.equal(options.domain, undefined);
    assert.equal(options.sameSite, 'lax');
  }
});

test('Render origin, port and custom domain determine the HTTPS Google callback', async () => {
  Object.assign(process.env, {
    MONGODB_URI: 'mongodb://127.0.0.1/unused',
    PORT: '10000',
    CLIENT_ORIGIN: '',
    GOOGLE_REDIRECT_URI: '',
    RENDER_EXTERNAL_URL: 'https://canteen-test.onrender.com/',
  });
  const { env } = await import('../src/config/env.js?render');
  assert.equal(env.port, 10000);
  assert.equal(env.clientOrigin, 'https://canteen-test.onrender.com');
  assert.equal(env.googleRedirectUri, env.clientOrigin + '/api/auth/google/callback');

  process.env.CLIENT_ORIGIN = 'https://canteen.example.org';
  process.env.GOOGLE_REDIRECT_URI = 'https://canteen.example.org/api/auth/google/callback';
  const custom = await import('../src/config/env.js?custom');
  assert.equal(custom.env.clientOrigin, process.env.CLIENT_ORIGIN);
  assert.equal(custom.env.googleRedirectUri, process.env.GOOGLE_REDIRECT_URI);

  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/auth/google/callback';
  await assert.rejects(import('../src/config/env.js?local-callback'), /GOOGLE_REDIRECT_URI/);
  process.env.GOOGLE_REDIRECT_URI = '';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  await assert.rejects(import('../src/config/env.js?local-origin'), /CLIENT_ORIGIN/);
  process.env.CLIENT_ORIGIN = '';
  process.env.RENDER_EXTERNAL_URL = '';
  await assert.rejects(import('../src/config/env.js?no-origin'), /CLIENT_ORIGIN/);
});
