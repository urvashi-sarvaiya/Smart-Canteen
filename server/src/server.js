import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { closeStreams } from './services/live.js';

async function closeDatabase() {
  try {
    await disconnectDatabase();
  } catch (error) {
    console.error(`Could not close the MongoDB connection (${error.name}).`);
    process.exitCode = 1;
  }
}

async function start() {
  await connectDatabase();

  const server = app.listen(env.port, '0.0.0.0', (error) => {
    if (error) {
      console.error(`Could not listen on port ${env.port} (${error.code}).`);
      process.exitCode = 1;
      void closeDatabase();
      return;
    }

    console.info(`Smart Canteen listening on port ${env.port}`);
  });

  function shutdown() {
    closeStreams();
    server.close(() => {
      void closeDatabase();
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
