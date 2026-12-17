const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 5000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535.');
}

const mongoUri = process.env.MONGODB_URI?.trim();

if (production && !mongoUri) {
  throw new Error('MONGODB_URI is required in production.');
}

function publicOrigin() {
  const configured = process.env.CLIENT_ORIGIN?.trim();
  const value =
    configured || (production ? process.env.RENDER_EXTERNAL_URL?.trim() : 'http://localhost:5173');
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Set CLIENT_ORIGIN or provide a valid RENDER_EXTERNAL_URL.');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    (production &&
      (url.protocol !== 'https:' || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url.hostname)))
  ) {
    throw new Error('CLIENT_ORIGIN must be an origin only. Use a public HTTPS origin in production.');
  }
  return url.origin;
}

const clientOrigin = publicOrigin();
const callback = new URL('/api/auth/google/callback', clientOrigin).href;
const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
if (production && redirectUri && redirectUri !== callback) {
  throw new Error('GOOGLE_REDIRECT_URI must match the public origin plus /api/auth/google/callback.');
}

export const env = {
  production,
  port,
  clientOrigin,
  googleRedirectUri: production ? callback : redirectUri,
  mongoUri,
};
