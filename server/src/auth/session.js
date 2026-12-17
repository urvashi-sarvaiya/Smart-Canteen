import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { authConfig } from '../config/auth.js';
import { User } from '../models/User.js';
import { HttpError } from '../middleware/errors.js';

const cookieOptions = {
  httpOnly: true, secure: authConfig.secureCookies, sameSite: 'lax', path: '/',
};
// Cookies on localhost are shared across ports. Isolate the disposable demo.
const demo = process.env.NODE_ENV === 'development' && process.env.LOCAL_DEMO === 'true';
const prefix = cookieOptions.secure ? '__Host-' : demo ? 'demo-' : '';
const issuer = 'smart-canteen';

export function setCookie(response, purpose, claims, seconds) {
  const token = jwt.sign(claims, authConfig.signingKey, {
    algorithm: 'HS256', issuer, audience: purpose, expiresIn: seconds, jwtid: randomUUID(),
  });
  response.cookie(prefix + purpose, token, { ...cookieOptions, maxAge: seconds * 1000 });
}

export function clearCookie(response, purpose) {
  response.clearCookie(prefix + purpose, cookieOptions);
}

export function readCookie(request, purpose) {
  try {
    return jwt.verify(request.cookies[prefix + purpose], authConfig.signingKey, {
      algorithms: ['HS256'], issuer, audience: purpose,
    });
  } catch {
    return null;
  }
}

export function publicUser(user) {
  const { name, email, phoneNumber, collegeId, customerType, role } = user;
  return { id: user.id, name, email, phoneNumber, collegeId, customerType, role };
}

export function startSession(response, user) {
  setCookie(response, 'session', { sub: user.id, version: user.sessionVersion ?? 0 }, 8 * 3600);
}

export async function requireAuth(request, _response, next) {
  const claims = readCookie(request, 'session');
  const user = claims && await User.findById(claims.sub).select('+sessionVersion');
  if (!user || claims.version !== user.sessionVersion) {
    throw new HttpError(401, 'Sign in to continue.');
  }
  request.user = user;
  next();
}

export function requireRole(role) {
  return (request, _response, next) => {
    if (request.user?.role !== role) throw new HttpError(403, 'Access denied.');
    next();
  };
}

export async function logout(request, response) {
  const claims = readCookie(request, 'session');
  for (const purpose of ['session', 'google-state', 'google-profile']) {
    clearCookie(response, purpose);
  }
  if (claims) {
    // A version change also revokes previously issued cookies on other devices.
    const version = claims.version === 0 ? { $in: [null, 0] } : claims.version;
    await User.updateOne({ _id: claims.sub, sessionVersion: version }, { $inc: { sessionVersion: 1 } });
  }
  response.sendStatus(204);
}
