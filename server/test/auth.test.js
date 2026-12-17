import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from '../src/models/User.js';
import { simulatedGoogle } from '../test-support/google.js';

let database;
let server;
let base;
let issueGoogleCode;
const secret = () => randomBytes(24).toString('hex');
const customer = {
  name: 'Test Customer', email: 'customer@college.example', password: secret(),
  phoneNumber: '+12025550100', collegeId: 'ST-123', customerType: 'Staff',
};

before(async () => {
  database = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: database.getUri('auth_test'), JWT_SECRET: secret(),
    CLIENT_ORIGIN: 'http://localhost:5173',
    GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: secret(),
    GOOGLE_REDIRECT_URI: 'http://localhost:5000/api/auth/google/callback',
  });
  const { connectDatabase } = await import('../src/config/database.js');
  await connectDatabase();
  const { googleClient } = await import('../src/auth/google.js');
  issueGoogleCode = simulatedGoogle(googleClient);
  const { app } = await import('../src/app.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await database?.stop();
});

async function request(path, { body, cookie, origin, status, method } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  const response = await fetch(base + path, {
    headers, method: method || (body ? 'POST' : 'GET'),
    body: body ? JSON.stringify(body) : undefined, redirect: 'manual',
  });
  const text = await response.text();
  assert.equal(response.status, status, path.split('?')[0]);
  assert.ok(!/passwordHash|sessionVersion|verificationHash|resetHash|"token"|"password"/i.test(text));
  assert.ok(!text.includes(customer.password));
  const cookies = response.headers.getSetCookie();
  return {
    data: text ? JSON.parse(text) : null,
    location: response.headers.get('location'),
    cookies,
    cookie: (key) => cookies.find(value => value.startsWith(key + '='))?.split(';')[0],
  };
}

function login(email, password, status = 200) {
  return request('/auth/login', { body: { email, password }, status });
}

async function passwordUser(id) {
  const email = id + '@college.example';
  const password = secret();
  await User.create({
    name: 'Test User', email, passwordHash: await bcrypt.hash(password, 10),
    collegeId: id, customerType: 'Staff',
  });
  return { email, password };
}

test('registration validates fields, rejects role assignment and enforces unique email and college ID', async () => {
  await request('/health', { status: 200 });
  for (const change of [
    { role: 'Admin' }, { password: 'short' }, { password: 'अ'.repeat(25) },
    { customerType: 'Admin' }, { phoneNumber: '' }, { email: 'missing' }, { collegeId: '' },
  ]) {
    await request('/auth/register', { body: { ...customer, ...change }, status: 400 });
  }
  await request('/auth/register', { body: customer, status: 201 });
  const saved = await User.findOne({ email: customer.email }).select('+passwordHash');
  assert.equal(saved.role, 'Customer');
  assert.ok(await bcrypt.compare(customer.password, saved.passwordHash));
  await request('/auth/register', {
    body: { ...customer, collegeId: 'ST-456', email: customer.email.toUpperCase() }, status: 409,
  });
  await request('/auth/register', {
    body: { ...customer, collegeId: 'st-123', email: 'other@college.example' }, status: 409,
  });
  await login(customer.email, customer.password);
});

test('login, session cookies, origin protection, role enforcement and logout', async () => {
  const { email, password } = await passwordUser('login');
  await request('/auth/me', { status: 401 });
  await request('/admin/me', { status: 401 });
  await login(email, secret(), 401);
  await login('absent@college.example', secret(), 401);
  const signedIn = await login(email, password);
  const cookie = signedIn.cookie('session');
  assert.ok(cookie && signedIn.cookies[0].includes('HttpOnly') && signedIn.cookies[0].includes('SameSite=Lax'));
  const profile = await request('/auth/me', { cookie, status: 200 });
  assert.equal(profile.data.user.customerType, 'Staff');
  await request('/admin/me', { cookie, status: 403 });
  await request('/auth/logout', { method: 'POST', cookie, origin: 'https://other.invalid', status: 403 });
  const logout = await request('/auth/logout', { method: 'POST', cookie, status: 204 });
  assert.ok(logout.cookie('session') === 'session=');
  await request('/auth/me', { cookie, status: 401 });
});

test('legacy verification flags do not prevent login or expose old account fields', async () => {
  const { email, password } = await passwordUser('legacy');
  for (const isEmailVerified of [false, true]) {
    await User.collection.updateOne({ email }, { $set: { isEmailVerified, verificationHash: secret(), resetHash: secret() } });
    const cookie = (await login(email, password)).cookie('session');
    const profile = await request('/auth/me', { cookie, status: 200 });
    assert.equal(profile.data.user.email, email);
    assert.ok(!('isEmailVerified' in profile.data.user));
  }
});

test('retired verification and password recovery routes are absent', async () => {
  for (const path of ['verify-email', 'resend-verification', 'forgot-password', 'reset-password']) {
    await request('/auth/' + path, { body: {}, status: 404 });
  }
});

test('password changes require the session and current password and revoke all sessions', async () => {
  const { email, password } = await passwordUser('change');
  const initial = await login(email, password);
  const cookie = (await login(email, password)).cookie('session');
  const changed = secret();
  await request('/auth/change-password', { body: { currentPassword: password, newPassword: changed }, status: 401 });
  await request('/auth/change-password', { body: { currentPassword: password, newPassword: password }, cookie, status: 400 });
  await request('/auth/change-password', {
    body: { currentPassword: secret(), newPassword: changed }, cookie, status: 400,
  });
  await request('/auth/change-password', {
    body: { currentPassword: password, newPassword: changed }, cookie, status: 204,
  });
  await request('/auth/me', { cookie, status: 401 });
  await request('/auth/me', { cookie: initial.cookie('session'), status: 401 });
  await login(email, password, 401);
  await login(email, changed);
});

const identity = { sub: 'student-google', email: 'google@college.example', name: 'Google User' };
const details = { customerType: 'Teacher', collegeId: 'TC-10', phoneNumber: '+12025550102' };

async function callback(claims, status, invalidState = false) {
  const start = await request('/auth/google', { status: 302 });
  const destination = new URL(start.location);
  const query = destination.searchParams;
  assert.equal(destination.origin, 'https://accounts.google.com');
  assert.equal(query.get('redirect_uri'), process.env.GOOGLE_REDIRECT_URI);
  assert.equal(query.get('code_challenge_method'), 'S256');
  assert.ok(query.get('state') && query.get('nonce') && query.get('code_challenge'));
  assert.ok(!start.location.includes(process.env.GOOGLE_CLIENT_SECRET));
  assert.ok(start.cookies.some(c => c.startsWith('google-state=') && c.includes('HttpOnly') &&
    c.includes('SameSite=Lax') && c.includes('Max-Age=600')));
  const code = issueGoogleCode(query, claims);
  const state = invalidState ? 'invalid' : query.get('state');
  const result = await request('/auth/google/callback?code=' + code + '&state=' + state, {
    cookie: start.cookie('google-state'), status,
  });
  assert.ok(result.cookie('google-state') === 'google-state=');
  if (status !== 303) {
    assert.ok(!result.cookie('session') && !result.cookie('google-profile'));
  }
  return result;
}

test('Google requires matching state, nonce, audience and a verified provider identity', async () => {
  await request('/auth/google/callback', { status: 400 });
  await callback(identity, 400, true);
  await callback({ ...identity, nonce: 'wrong' }, 401);
  await callback({ ...identity, aud: 'another-app' }, 401);
  await callback({ ...identity, email_verified: false }, 401);
  await request('/auth/google/profile', { status: 401 });
  assert.equal(await User.countDocuments({ email: identity.email }), 0);
});

test('Google enrollment requires a complete Customer profile and returning users keep their account', async () => {
  const enrollment = await callback(identity, 303);
  assert.equal(enrollment.location, process.env.CLIENT_ORIGIN + '/complete-profile');
  const cookie = enrollment.cookie('google-profile');
  assert.ok(cookie && enrollment.cookie('session') === 'session=');
  const path = '/auth/google/profile';
  const pending = await request(path, { cookie, status: 200 });
  assert.deepEqual(pending.data, { email: identity.email, name: identity.name, profileRequired: true });
  await request('/auth/me', { cookie, status: 401 });
  for (const change of [{ role: 'Admin' }, { email: customer.email }, { collegeId: '' }, { phoneNumber: '' }, { customerType: 'Admin' }]) {
    await request(path, { cookie, body: { ...details, ...change }, status: 400 });
  }
  const completed = await request(path, { cookie, body: details, status: 201 });
  assert.equal(completed.data.user.role, 'Customer');
  assert.ok(completed.cookie('google-profile') === 'google-profile=');
  const session = completed.cookie('session');
  await request('/auth/me', { cookie: session, status: 200 });
  await request('/admin/me', { cookie: session, status: 403 });
  await request('/auth/logout', { cookie: session, method: 'POST', status: 204 });
  await request('/auth/me', { cookie: session, status: 401 });
  const returning = await callback(identity, 303);
  assert.equal(returning.location, process.env.CLIENT_ORIGIN + '/profile');
  assert.ok(returning.cookies.some(c => c.startsWith('session=') && c.includes('HttpOnly') &&
    c.includes('SameSite=Lax') && c.includes('Max-Age=28800')));
  const profile = await request('/auth/me', { cookie: returning.cookie('session'), status: 200 });
  assert.deepEqual(profile.data.user, completed.data.user);
  assert.equal(await User.countDocuments({ 'google.sub': identity.sub }), 1);
});

test('Google keeps password accounts separate and blocks mismatched identities', async () => {
  const existing = await passwordUser('existing');
  await callback({ sub: 'different', email: existing.email }, 409);
  assert.ok(!(await User.findOne({ email: existing.email })).google?.sub);
  await login(existing.email, existing.password);
  const partial = await User.create({
    name: 'Returning', email: 'partial@college.example', customerType: 'Student', google: { sub: 'partial' },
  });
  await callback({ sub: 'partial', email: 'other@college.example' }, 403);
  const setup = await callback({ sub: 'partial', email: partial.email, name: partial.name }, 303);
  const completed = await request('/auth/google/profile', {
    cookie: setup.cookie('google-profile'), body: { ...details, collegeId: 'TC-11' }, status: 201,
  });
  assert.equal(completed.data.user.id, partial.id);
});

test('Admin seed is repeatable, grants Admin access and refuses to promote customers', async () => {
  const email = 'admin@college.example';
  const password = secret();
  function seed(address, input) {
    return promisify(execFile)(process.execPath, ['scripts/seed-admin.js'], {
      env: { ...process.env, ADMIN_NAME: 'Test Admin', ADMIN_EMAIL: address, ADMIN_PASSWORD: input },
      cwd: new URL('../', import.meta.url), windowsHide: true,
    });
  }
  await seed(email, password);
  await seed(email, secret());
  const existing = await passwordUser('ordinary');
  await assert.rejects(seed(existing.email, secret()));
  assert.equal(await User.countDocuments({ role: 'Admin' }), 1);
  const signedIn = await login(email, password);
  await request('/admin/me', { cookie: signedIn.cookie('session'), status: 200 });
});

test('Google cannot open an Admin session even with a matching subject', async () => {
  const admin = await User.create({ role: 'Admin', name: 'Manager', email: 'manager@college.example', google: { sub: 'admin-google' } });
  await callback({ sub: admin.google.sub, email: admin.email }, 403);
});

test('login throttles repeated failures', async () => {
  const account = await passwordUser('throttle');
  for (let index = 0; index <= 10; index++) {
    const res = await fetch(base + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account.email, password: secret() }),
    });
    if (res.status === 429) return;
    assert.equal(res.status, 401);
  }
  assert.fail('Expected rate limiting after unsuccessful requests.');
});
