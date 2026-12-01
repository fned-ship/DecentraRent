import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env, validateEnv } from './config/env.js';
import type { Server } from 'node:http';

let server: Server | undefined;

async function startServer(): Promise<void> {
  validateEnv();
  await connectDatabase(env.mongoUri);
  process.stdout.write('MongoDB connected.\n');
  server = createApp().listen(env.port, () => process.stdout.write(`DecentraRent API listening on http://127.0.0.1:${env.port}\n`));
}

try {
  await startServer();
} catch {
  process.stderr.write('Backend startup failed: verify MongoDB is running and local backend configuration is valid. The API did not start.\n');
  process.exitCode = 1;
}

async function shutdown(signal: string) {
  process.stdout.write(`${signal}: shutting down backend\n`);
  if (!server) { await disconnectDatabase(); return; }
  server.close(async () => { await disconnectDatabase(); process.exit(0); });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
