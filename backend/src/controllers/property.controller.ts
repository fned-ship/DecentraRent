import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { MongoPropertyRepository, PropertyService } from '../services/property.service.js';
import { EthersChainService } from '../services/blockchain.service.js';
import { storeDocument, storeImage, verifyStoredDocument, verifyStoredImage, type StoredDocument, type StoredFile } from '../services/storage.service.js';

const verifyStoredFile = (directory: string, file: StoredFile) => file.mimeType === 'application/pdf'
  ? verifyStoredDocument(directory, file as StoredDocument)
  : verifyStoredImage(directory, file);

let singleton: PropertyService | undefined;
function getService(): PropertyService {
  singleton ??= new PropertyService(new MongoPropertyRepository(), new EthersChainService(env.rpcUrl, env.contractAddress, env.contractAbiPath, env.chainId), env.chainId.toString(), env.publicApiBaseUrl);
  return singleton;
}

export function createPropertyHandlers(service = getService()) {
  const createDraft = (request: Request, response: Response, next: NextFunction) => {
    void service.createDraft(request.body).then((data) => response.status(201).json(data)).catch(next);
  };
  const confirmDraft = (request: Request, response: Response, next: NextFunction) => {
    const txHash = request.body?.transactionHash;
    if (typeof txHash !== 'string') { response.status(400).json({ error: 'transactionHash is required.' }); return; }
    void service.confirmDraft(String(request.params.draftId), txHash).then((data) => response.json(data)).catch(next);
  };
  const getDraft = (request: Request, response: Response, next: NextFunction) => {
    void service.getDraft(String(request.params.draftId)).then((data) => response.json(data)).catch(next);
  };
  const listProperties = (request: Request, response: Response, next: NextFunction) => {
    const offset = parsePage(request.query.offset, 0);
    const limit = parsePage(request.query.limit, 20);
    if (offset === null || limit === null || limit < 1 || limit > 100) { response.status(400).json({ error: 'offset must be non-negative; limit must be between 1 and 100.' }); return; }
    void service.list(offset, limit).then((items) => response.json({ items, offset, limit })).catch(next);
  };
  const getProperty = (request: Request, response: Response, next: NextFunction) => {
    void service.get(request.params.id, env.uploadDir, verifyStoredFile).then((data) => response.json(data)).catch(next);
  };
  const verifyProperty = (request: Request, response: Response, next: NextFunction) => {
    void service.get(request.params.id, env.uploadDir, verifyStoredFile).then((data) => response.json(data.verification)).catch(next);
  };
  const getPropertyHash = (request: Request, response: Response, next: NextFunction) => {
    void service.get(request.params.id, env.uploadDir, verifyStoredFile).then((data: any) => response.json({ propertyId: data.propertyId, storedHash: data.metadataHash, calculatedHash: data.verification.calculatedHash, onChainHash: data.verification.onChainHash, verified: data.verification.verified })).catch(next);
  };
  const getPropertyNft = (request: Request, response: Response, next: NextFunction) => {
    void service.getNft(request.params.id, env.uploadDir, verifyStoredFile).then((data) => response.json(data)).catch(next);
  };
  const getNftMetadata = (request: Request, response: Response, next: NextFunction) => {
    void service.getNftMetadata(String(request.params.draftId), env.uploadDir, verifyStoredFile).then((data) => response.json(data)).catch(next);
  };
  const updatePropertyMetadata = (request: Request, response: Response, next: NextFunction) => {
    void service.createDraft({ operation: 'update', propertyId: request.params.id, metadata: request.body?.metadata }).then((data) => response.status(201).json(data)).catch(next);
  };
  const archiveProperty = (request: Request, response: Response, next: NextFunction) => {
    const txHash = request.body?.transactionHash;
    if (typeof txHash !== 'string') { response.status(400).json({ error: 'transactionHash is required for verified owner unlisting.' }); return; }
    void service.archive(request.params.id, txHash).then(() => response.status(204).end()).catch(next);
  };
  const uploadFile = (request: Request, response: Response, next: NextFunction) => {
    if (!request.file) { response.status(400).json({ error: 'Upload one image or PDF using the multipart field "file".' }); return; }
    const store = request.file.mimetype === 'application/pdf' ? storeDocument : storeImage;
    void store(env.uploadDir, request.file.buffer, request.file.mimetype).then((file) => response.status(201).json({ ...file, kind: file.mimeType === 'application/pdf' ? 'document' : 'image', url: `/uploads/${file.storageKey}` })).catch(next);
  };
  return { createDraft, confirmDraft, getDraft, getNftMetadata, listProperties, getProperty, getPropertyNft, getPropertyHash, verifyProperty, updatePropertyMetadata, archiveProperty, uploadFile };
}

function parsePage(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}
