import { randomBytes } from 'node:crypto';

const production = process.env.NODE_ENV === 'production';
const signingKey = process.env.JWT_SECRET;
if ((production || signingKey) && Buffer.byteLength(signingKey || '') < 32) {
  throw new Error('Set JWT_SECRET to a random key of at least 32 bytes.');
}

export const authConfig = {
  // A fresh checkout can run locally. Production always requires a persistent key.
  signingKey: signingKey || randomBytes(48),
  secureCookies: production,
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  },
};
