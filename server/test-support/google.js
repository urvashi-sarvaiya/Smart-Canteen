import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

// Only tests import this fixture. The SDK still builds the authorization and
// token requests and verifies the ID token signature, issuer and audience.
export function simulatedGoogle(client) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const codes = new Map();
  client.getFederatedSignonCertsAsync = async () => ({
    certs: { local: publicKey.export({ type: 'spki', format: 'pem' }) },
  });
  client.transporter.request = async ({ data }) => {
    const code = data.get('code');
    const grant = codes.get(code);
    codes.delete(code);
    const challenge = createHash('sha256').update(data.get('code_verifier')).digest('base64url');
    if (
      !grant ||
      challenge !== grant.challenge ||
      data.get('redirect_uri') !== grant.redirect ||
      data.get('client_id') !== process.env.GOOGLE_CLIENT_ID ||
      data.get('client_secret') !== process.env.GOOGLE_CLIENT_SECRET
    ) {
      throw new Error('Invalid test grant');
    }
    const idToken = jwt.sign(grant.claims, privateKey, {
      algorithm: 'RS256',
      keyid: 'local',
      expiresIn: '5m',
    });
    return { data: { id_token: idToken } };
  };
  return (query, identity) => {
    const code = randomBytes(24).toString('hex');
    codes.set(code, {
      challenge: query.get('code_challenge'),
      redirect: query.get('redirect_uri'),
      claims: {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        nonce: query.get('nonce'),
        email_verified: true,
        ...identity,
      },
    });
    return code;
  };
}
