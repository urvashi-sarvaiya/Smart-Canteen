import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { User } from '../models/User.js';
import { HttpError } from '../middleware/errors.js';
import { clearCookie, publicUser, startSession } from './session.js';

export function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

// Keep the password comparison work similar for unknown and Google-only accounts.
const dummyHash = hashPassword(randomBytes(32).toString('hex'));

export async function register(request, response) {
  const { password, ...profile } = request.body;
  await User.create({ ...profile, role: 'Customer', passwordHash: await hashPassword(password) });
  response.status(201).json({ message: 'Account created. Sign in to continue.' });
}

export async function login(request, response) {
  const { email, password } = request.body;
  const user = await User.findOne({ email }).select('+passwordHash +sessionVersion');
  const hash = user?.passwordHash ?? await dummyHash;
  const matches = await bcrypt.compare(password, hash);
  if (!user?.passwordHash || !matches) {
    throw new HttpError(401, 'Invalid email or password.');
  }
  startSession(response, user);
  response.json({ user: publicUser(user) });
}

export async function changePassword(request, response) {
  const { currentPassword, newPassword } = request.body;
  const user = await User.findById(request.user.id).select('+passwordHash +sessionVersion');
  if (!user?.passwordHash || user.sessionVersion !== request.user.sessionVersion ||
      !await bcrypt.compare(currentPassword, user.passwordHash)) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  if (currentPassword === newPassword) throw new HttpError(400, 'Choose a different password.');
  const passwordHash = await hashPassword(newPassword);
  const version = user.sessionVersion === 0 ? { $in: [null, 0] } : user.sessionVersion;
  const result = await User.updateOne(
    { _id: user._id, passwordHash: user.passwordHash, sessionVersion: version },
    { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
  );
  if (!result.matchedCount) throw new HttpError(409, 'Account changed. Sign in again.');
  clearCookie(response, 'session');
  response.sendStatus(204);
}
