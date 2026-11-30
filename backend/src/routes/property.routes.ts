import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { imageUpload } from '../middleware/upload.middleware.js';
import { createPropertyHandlers } from '../controllers/property.controller.js';
import type { PropertyService } from '../services/property.service.js';

export function createPropertyRouter(service?: PropertyService) {
  const router = Router();
  const handlers = createPropertyHandlers(service);
  const sensitiveLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });
  router.post('/uploads', sensitiveLimiter, imageUpload, handlers.uploadImage);
  router.post('/properties/drafts', sensitiveLimiter, handlers.createDraft);
  router.get('/properties/drafts/:draftId', handlers.getDraft);
  router.get('/nft-metadata/:draftId', handlers.getNftMetadata);
  router.post('/properties/drafts/:draftId/confirm', sensitiveLimiter, handlers.confirmDraft);
  router.get('/properties', handlers.listProperties);
  router.post('/properties', sensitiveLimiter, handlers.createDraft);
  router.get('/properties/:id/verify', handlers.verifyProperty);
  router.get('/properties/:id/hash', handlers.getPropertyHash);
  router.get('/properties/:id/nft', handlers.getPropertyNft);
  router.put('/properties/:id', sensitiveLimiter, handlers.updatePropertyMetadata);
  router.delete('/properties/:id', sensitiveLimiter, handlers.archiveProperty);
  router.get('/properties/:id', handlers.getProperty);
  return router;
}
