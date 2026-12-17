import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { randomBytes } from 'node:crypto';
import { seedDemo } from './seed-demo.js';
import { closeStreams } from '../src/services/live.js';

if (process.env.NODE_ENV === 'production')
  throw new Error('The demo requires a development environment.');
const database = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
Object.assign(process.env, {
  NODE_ENV: 'development',
  MONGODB_URI: database.getUri('smart_canteen_demo'),
  CLIENT_ORIGIN: 'http://localhost:5180',
  PORT: '5001',
  LOCAL_DEMO: 'true',
  JWT_SECRET: randomBytes(48).toString('hex'),
  CLOUDINARY_CLOUD_NAME: '',
  GOOGLE_CLIENT_ID: '',
});
const { connectDatabase, disconnectDatabase } = await import('../src/config/database.js');
const { app } = await import('../src/app.js');
let server;
async function close() {
  closeStreams();
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  await database.stop();
}
try {
  await connectDatabase();
  await seedDemo();
  server = app.listen(5001, '127.0.0.1', async (error) => {
    if (error) {
      console.error('Demo port unavailable.');
      process.exitCode = 1;
      return close();
    }
    console.log('Local demo ready.');
  });
  process.once('SIGTERM', close);
  process.once('SIGINT', close);
} catch (error) {
  console.error('Demo startup failed', error.name);
  process.exitCode = 1;
  await close();
}
