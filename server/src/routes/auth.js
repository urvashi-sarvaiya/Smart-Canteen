import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';
import * as accounts from '../auth/accounts.js';
import * as google from '../auth/google.js';
import * as input from '../auth/validation.js';
import { logout, publicUser, requireAuth, requireRole } from '../auth/session.js';

function limitRequests(limit, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, limit, skipSuccessfulRequests,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many requests. Try again later.' },
  });
}

const loginLimit = limitRequests(10, true);
const registrationLimit = limitRequests(10);
const passwordLimit = limitRequests(15);
const googleLimit = limitRequests(30);

export const authRouter = Router();
export const adminRouter = Router();

function currentUser(request, response) {
  response.json({ user: publicUser(request.user) });
}

export function protectRequests(request, response, next) {
  response.set('Cache-Control', 'no-store');
  const origin = request.get('origin');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    if ((origin && origin !== env.clientOrigin) ||
        (!origin && request.get('sec-fetch-site') === 'cross-site')) {
      throw new HttpError(403, 'Request origin denied.');
    }
    if (request.body !== undefined && !request.is('application/json')) {
      throw new HttpError(415, 'Send a JSON request body.');
    }
  }
  next();
}

authRouter.post('/register', input.validate(input.register), registrationLimit, accounts.register);
authRouter.post('/login', loginLimit, input.validate(input.login), accounts.login);
authRouter.post('/logout', logout);
authRouter.get('/me', requireAuth, currentUser);

authRouter.post('/change-password', passwordLimit, requireAuth,
  input.validate(input.change), accounts.changePassword);

authRouter.get('/google', googleLimit, google.beginGoogle);
authRouter.get('/google/callback', googleLimit, google.googleCallback, google.googleFailure);
authRouter.get('/google/profile', google.getProfile);
authRouter.post('/google/profile', googleLimit, input.validate(input.googleProfile), google.completeProfile);

adminRouter.use(requireAuth, requireRole('Admin'));
adminRouter.get('/me', currentUser);
