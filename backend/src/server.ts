import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env, validateEnv } from './config/env.js';

validateEnv();
try {
  await connectDatabase(env.mongoUri);
  process.stdout.write('MongoDB connected.\n');
} catch {
  process.stderr.write('MongoDB is unavailable. The API will start, but metadata endpoints will return a database error until MongoDB is running.\n');
}
const server = createApp().listen(env.port, () => process.stdout.write(`DecentraRent API listening on http://127.0.0.1:${env.port}\n`));

async function shutdown(signal: string) {
  process.stdout.write(`${signal}: shutting down backend\n`);
  server.close(async () => { await disconnectDatabase(); process.exit(0); });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
