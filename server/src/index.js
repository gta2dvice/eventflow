import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { loadConfig } from './config/env.js';
import { formatMongoError } from './utils/mongoDiagnostics.js';

async function start() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  try {
    await connectDatabase(config.mongoUri, config.demoMode ? { directConnection: true } : undefined);
  } catch (error) {
    console.error('MongoDB startup failed. Check MONGODB_URI, database permissions and Atlas network access.');
    if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
      for (const detail of formatMongoError(error)) console.error(detail);
      console.error('Run npm run db:diagnose from the project root for a step-by-step check.');
    }
    await mongoose.disconnect().catch(() => console.error('Could not close the database connection after startup failed.'));
    process.exitCode = 1;
    return;
  }

  const { app, services } = createApp(config);
  if (!services.media.enabled) console.warn('Cloudinary is not configured. Logo uploads are unavailable.');
  if (!services.email.enabled) console.warn('SMTP is not configured. Confirmation email delivery is unavailable.');
  const server = app.listen(config.port, ...(config.demoMode ? ['127.0.0.1'] : []), () => console.log(`EventFlow API listening on port ${config.port}`));
  server.on('error', async (error) => {
    console.error('API could not listen:', error.code ?? error.name);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(async () => { await mongoose.disconnect(); }));
  }
}

await start();
