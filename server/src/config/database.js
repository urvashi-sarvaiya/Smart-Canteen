import mongoose from 'mongoose';
import { env } from './env.js';
import * as models from '../models/index.js';

mongoose.set('runValidators', true);

export async function connectDatabase() {
  if (!env.mongoUri) {
    console.info('MONGODB_URI is empty. Starting without a database.');
    return;
  }

  try {
    await mongoose.connect(env.mongoUri);
  } catch (error) {
    throw new Error(
      `MongoDB connection failed (${error.name}). Check MONGODB_URI and Atlas network access.`,
    );
  }

  try {
    await Promise.all(Object.values(models).map((model) => model.init()));
    console.info('MongoDB connected and model indexes ready.');
  } catch (error) {
    await mongoose.disconnect();
    throw new Error(`MongoDB index initialization failed (${error.code ?? error.name}).`);
  }
}

export function getDatabaseStatus() {
  if (!env.mongoUri) {
    return 'not_configured';
  }

  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

export function disconnectDatabase() {
  return mongoose.disconnect();
}
