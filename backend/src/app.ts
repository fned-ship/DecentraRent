import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { env } from './config/env.js';
import { getDatabaseStatus } from './config/database.js';
import { createPropertyRouter } from './routes/property.routes.js';
import { errorMiddleware } from './middleware/error.middleware.js';
import type { PropertyService } from './services/property.service.js';
import { checkBlockchainHealth } from './services/blockchain.service.js';

export type HealthProbe = () => Promise<Awaited<ReturnType<typeof checkBlockchainHealth>>>;

export function createApp(service?: PropertyService, healthProbe: HealthProbe = () => checkBlockchainHealth({
  rpcUrl: env.rpcUrl,
  chainId: env.chainId,
  contractAddress: env.contractAddress,
  abiPath: env.contractAbiPath,
})) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.frontendOrigin, methods: ['GET', 'POST', 'PUT', 'DELETE'], credentials: false }));
  app.use(express.json({ limit: '64kb', strict: true }));
  app.get('/health/live', (_request, response) => response.json({ status: 'ok' }));
  app.get('/health', (_request, response, next) => {
    void healthProbe().then((blockchain) => {
      const database = getDatabaseStatus();
      const ready = database === 'connected' && blockchain.rpc === 'connected'
        && blockchain.chain === 'correct' && blockchain.contract === 'deployed' && blockchain.abi === 'available';
      response.status(ready ? 200 : 503).json({
        status: ready ? 'ok' : 'degraded',
        api: 'ok',
        database,
        blockchain: { rpc: blockchain.rpc, chain: blockchain.chain },
        contract: blockchain.contract,
        abi: blockchain.abi,
      });
    }).catch(next);
  });
  app.use('/uploads', express.static(env.uploadDir, { dotfiles: 'deny', index: false, maxAge: '1d', immutable: true, fallthrough: false }));
  app.use('/api', createPropertyRouter(service));
  app.use((_request, response) => response.status(404).json({ error: 'Route not found.' }));
  app.use(errorMiddleware);
  return app;
}

export const uploadPath = path.resolve(env.uploadDir);
