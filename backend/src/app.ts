import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { env } from './config/env.js';
import { isDatabaseConnected } from './config/database.js';
import { createPropertyRouter } from './routes/property.routes.js';
import { errorMiddleware } from './middleware/error.middleware.js';
import type { PropertyService } from './services/property.service.js';

export function createApp(service?: PropertyService) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.frontendOrigin, methods: ['GET', 'POST', 'PUT', 'DELETE'], credentials: false }));
  app.use(express.json({ limit: '64kb', strict: true }));
  app.get('/health', (_request, response) => response.json({ status: 'ok', database: isDatabaseConnected() ? 'connected' : 'unavailable' }));
  app.use('/uploads', express.static(env.uploadDir, { dotfiles: 'deny', index: false, maxAge: '1d', immutable: true, fallthrough: false }));
  app.use('/api', createPropertyRouter(service));
  app.use((_request, response) => response.status(404).json({ error: 'Route not found.' }));
  app.use(errorMiddleware);
  return app;
}

export const uploadPath = path.resolve(env.uploadDir);
