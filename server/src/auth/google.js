import { randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { authConfig } from '../config/auth.js';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';
import { User } from '../models/User.js';
import { clearCookie, publicUser, readCookie, setCookie, startSession } from './session.js';
import { email, name } from './validation.js';

const { clientId, clientSecret } = authConfig.google;
const redirectUri = env.googleRedirectUri;
export const googleClient =
  clientId && clientSecret && redirectUri ? new OAuth2Client(clientId, clientSecret, redirectUri) : null;

export async function beginGoogle(_request, response) {
  if (!googleClient) throw new HttpError(503, 'Google sign-in is not configured.');
  const state = randomBytes(32).toString('hex');
  const nonce = randomBytes(32).toString('hex');
  const { codeVerifier, codeChallenge } = await googleClient.generateCodeVerifierAsync();
  clearCookie(response, 'google-profile');
  setCookie(response, 'google-state', { state, nonce, codeVerifier }, 600);
  const location = googleClient.generateAuthUrl({
    scope: ['openid', 'email', 'profile'],
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  response.status(302).location(location).end();
}

async function getIdentity(code, flow) {
  try {
    const { tokens } = await googleClient.getToken({ code, codeVerifier: flow.codeVerifier });
    const ticket = await googleClient.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
    const claims = ticket.getPayload();
    if (
      typeof claims.sub !== 'string' ||
      !claims.sub.trim() ||
      claims.sub !== claims.sub.trim() ||
      claims.nonce !== flow.nonce ||
      claims.email_verified !== true
    ) {
      throw new Error();
    }
    return {
      sub: claims.sub,
      email: email.parse(claims.email),
      name: name.safeParse(claims.name).data,
    };
  } catch {
    throw new HttpError(401, 'Google identity could not be verified.');
  }
}

export async function googleCallback(request, response) {
  const flow = readCookie(request, 'google-state');
  clearCookie(response, 'google-state');
  const { code, state } = request.query;
  if (!googleClient || !flow || typeof state !== 'string' || state !== flow.state) {
    throw new HttpError(400, 'Invalid or expired Google sign-in request.');
  }
  if (request.query.error === 'access_denied') {
    return response
      .status(303)
      .location(new URL('/login?google=cancelled', env.clientOrigin).href)
      .end();
  }
  if (request.query.error !== undefined || typeof code !== 'string' || !code) {
    throw new HttpError(400, 'Invalid Google sign-in response.');
  }
  const identity = await getIdentity(code, flow);
  const user = await User.findOne({ 'google.sub': identity.sub }).select('+sessionVersion');
  // Only the stable Google subject can identify a returning account.
  if (user && (user.email !== identity.email || user.role !== 'Customer')) {
    throw new HttpError(403, 'Use your original sign-in method.');
  }
  if (!user && (await User.exists({ email: identity.email }))) {
    throw new HttpError(409, 'Use your original sign-in method.');
  }
  if (user?.name && user.collegeId && user.phoneNumber && user.customerType) {
    startSession(response, user);
    return response.status(303).location(new URL('/profile', env.clientOrigin).href).end();
  }

  clearCookie(response, 'session');
  setCookie(response, 'google-profile', identity, 600);
  response.status(303).location(new URL('/complete-profile', env.clientOrigin).href).end();
}

// Browser redirects use fixed error codes so provider details stay out of the URL.
export function googleFailure(error, request, response, next) {
  if (!(error instanceof HttpError) || request.accepts(['json', 'html']) !== 'html') {
    return next(error);
  }
  const reason = [403, 409].includes(error.status) ? 'conflict' : 'failed';
  response
    .status(303)
    .location(new URL('/login?google=' + reason, env.clientOrigin).href)
    .end();
}

function pendingProfile(request) {
  const profile = readCookie(request, 'google-profile');
  if (!profile) throw new HttpError(401, 'Sign in with Google to complete registration.');
  return profile;
}

export function getProfile(request, response) {
  const { email, name } = pendingProfile(request);
  response.json({ email, name, profileRequired: true });
}

export async function completeProfile(request, response) {
  const identity = pendingProfile(request);
  const profile = { ...request.body, name: request.body.name || identity.name };
  if (!profile.name) throw new HttpError(400, 'Full name is required.');

  // Never change a completed profile by replaying an old enrollment cookie.
  let user = await User.findOneAndUpdate(
    {
      'google.sub': identity.sub,
      email: identity.email,
      role: 'Customer',
      $or: ['name', 'collegeId', 'phoneNumber', 'customerType'].map((field) => ({
        [field]: { $in: [null, ''] },
      })),
    },
    { $set: profile },
    { returnDocument: 'after' },
  ).select('+sessionVersion');
  if (!user) {
    user = await User.create({
      ...profile,
      role: 'Customer',
      email: identity.email,
      google: { sub: identity.sub },
    });
  }
  clearCookie(response, 'google-profile');
  startSession(response, user);
  response.status(201).json({ user: publicUser(user) });
}
