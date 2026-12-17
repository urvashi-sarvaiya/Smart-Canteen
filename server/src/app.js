import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { env } from './config/env.js';
import { handleError } from './middleware/errors.js';
import { adminRouter, authRouter, protectRequests } from './routes/auth.js';
import { healthRouter } from './routes/health.js';
import { publicRoutes } from './routes/public.js';
import { customer } from './routes/customer.js';
import { management } from './routes/management.js';
import { imageDirectory, localImages } from './services/images.js';

export const app = express();

app.disable('x-powered-by');
// Render terminates TLS at the proxy immediately in front of the service.
if (env.production && process.env.RENDER === 'true') app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com'],
        connectSrc: ["'self'"],
      },
    },
  }),
);
if (!env.production) app.use(cors({ origin: [env.clientOrigin], credentials: true }));
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());
app.use('/api', healthRouter);
app.use('/api/auth', protectRequests, authRouter);
adminRouter.use(management);
app.use('/api/admin', protectRequests, adminRouter);
if (localImages) app.use('/api/photos', express.static(imageDirectory));
app.use('/api/customer', protectRequests, customer);
app.use('/api', protectRequests, publicRoutes);

function notFound(_request, response) {
  response.status(404).json({ error: 'Route not found' });
}

// Keep API errors and missing static assets out of React Router.
app.use('/api', notFound);
if (env.production) {
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  const index = path.join(dist, 'index.html');
  if (!existsSync(index))
    throw new Error('Missing client/dist/index.html. Run npm run build before starting.');

  app.use(
    '/assets',
    express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }),
    notFound,
  );
  app.use(express.static(dist, { index: false, redirect: false }));
  app.get('/{*path}', (request, response, next) => {
    if (!request.accepts('html') || path.extname(request.path) || request.path.includes('/.'))
      return next();
    response.set('Cache-Control', 'no-cache').sendFile(index);
  });
}
app.use(notFound);

app.use(handleError);
