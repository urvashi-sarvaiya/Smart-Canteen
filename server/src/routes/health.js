import { Router } from 'express';
import { getDatabaseStatus } from '../config/database.js';

export const healthRouter = Router();

healthRouter.get('/health', (_request, response) => {
  const database = getDatabaseStatus();
  const isReady = database !== 'disconnected';

  response.set('Cache-Control', 'no-store');
  response.status(isReady ? 200 : 503).json({
    status: isReady ? 'ok' : 'unavailable',
    database,
  });
});
