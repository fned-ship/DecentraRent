import { randomUUID } from 'node:crypto';
import { getAddress } from 'ethers';
import { env } from '../config/env.js';
import { PropertyDraftModel, PropertyModel } from '../models/Property.js';
import { equalHashes, metadataHash, normalizeMetadata, type PropertyMetadataInput } from './hashing.service.js';
import type { ChainAdapter } from './blockchain.service.js';
import type { StoredDocument, StoredFile, StoredImage } from './storage.service.js';

export class HttpError extends Error {
  constructor(readonly statusCode: number, message: string) { super(message); }
}

export type PropertyRepository = {
  createDraft(value: Record<string, unknown>): Promise<any>;
  findDraft(id: string): Promise<any | null>;
  confirmDraft(id: string, property: Record<string, unknown>): Promise<any>;
  findProperty(chainId: string, propertyId: string): Promise<any | null>;
  upsertProperty(chainId: string, propertyId: string, property: Record<string, unknown>): Promise<any>;
  listProperties(chainId: string, offset: number, limit: number): Promise<any[]>;
  archiveProperty(chainId: string, propertyId: string): Promise<void>;
};

export class MongoPropertyRepository implements PropertyRepository {
  async createDraft(value: Record<string, unknown>): Promise<any> { return PropertyDraftModel.create(value); }
  async findDraft(id: string): Promise<any | null> { return PropertyDraftModel.findOne({ draftId: id }).lean().exec(); }
  async confirmDraft(id: string, property: Record<string, unknown>): Promise<any> {
    await PropertyDraftModel.updateOne({ draftId: id }, { $set: { status: 'confirmed', propertyId: property.propertyId, transactionHash: property.transactionHash }, $unset: { expiresAt: 1 } }).exec();
    return PropertyDraftModel.findOne({ draftId: id }).lean().exec();
  }
  async findProperty(chainId: string, propertyId: string): Promise<any | null> { return PropertyModel.findOne({ chainId, propertyId }).lean().exec(); }
  async upsertProperty(chainId: string, propertyId: string, property: Record<string, unknown>): Promise<any> {
    return PropertyModel.findOneAndUpdate({ chainId, propertyId }, { $set: property }, { upsert: true, new: true, runValidators: true }).lean().exec();
  }
  async listProperties(chainId: string, offset: number, limit: number): Promise<any[]> {
    return PropertyModel.find({ chainId, archived: false }).sort({ updatedAt: -1 }).skip(offset).limit(limit).lean().exec();
  }
  async archiveProperty(chainId: string, propertyId: string): Promise<void> { await PropertyModel.updateOne({ chainId, propertyId }, { $set: { archived: true } }).exec(); }
}

export class PropertyService {
  constructor(private readonly repository: PropertyRepository, private readonly chain: ChainAdapter, private readonly chainId: string, private readonly publicApiBaseUrl: string) {}

  async createDraft(raw: Record<string, unknown>): Promise<Record<string, unknown>> {
    const operation = raw.operation;
    if (operation !== 'create' && operation !== 'update') throw new HttpError(400, 'operation must be create or update.');
    const targetPropertyId = raw.propertyId == null ? null : validatePropertyId(raw.propertyId);
    if ((operation === 'create' && targetPropertyId) || (operation === 'update' && !targetPropertyId)) throw new HttpError(400, 'Create drafts omit propertyId; update drafts require it.');
    if (targetPropertyId) {
      try { await this.chain.getProperty(targetPropertyId); }
      catch { throw new HttpError(502, 'On-chain property lookup failed. Check the configured local RPC and property ID.'); }
    }
    const metadata = parseMetadata(raw.metadata);
    if (Buffer.byteLength(metadata.title, 'utf8') > 100 || Buffer.byteLength(metadata.location, 'utf8') > 100) throw new HttpError(400, 'Title and location must each be at most 100 UTF-8 bytes.');
    if (metadata.images.length > 10) throw new HttpError(400, 'A property may reference at most 10 images.');
    if (metadata.documents.length > 5) throw new HttpError(400, 'A property may reference at most 5 PDF documents.');
    const hash = metadataHash(metadata);
    const draftId = randomUUID();
    const uri = `${this.publicApiBaseUrl.replace(/\/$/, '')}/api/nft-metadata/${draftId}`;
    if (Buffer.byteLength(uri, 'utf8') > 128) throw new HttpError(500, 'Configured public API URL is too long for the contract metadataURI field.');
    const draft = await this.repository.createDraft({ draftId, operation, chainId: this.chainId, targetPropertyId, ...metadata, metadataHash: hash, metadataURI: uri, status: 'pending' });
    return { draftId, operation, propertyId: targetPropertyId, metadataHash: hash, metadataURI: uri, status: 'pending', propertyInput: { title: metadata.title, location: metadata.location, monthlyRent: metadata.monthlyRentWei, metadataHash: hash, metadataURI: uri }, createdAt: draft.createdAt };
  }

  async confirmDraft(draftId: string, transactionHash: string): Promise<Record<string, unknown>> {
    const draft = await this.repository.findDraft(draftId);
    if (!draft) throw new HttpError(404, 'Metadata draft not found.');
    if (draft.status === 'confirmed') {
      if (draft.transactionHash?.toLowerCase() !== transactionHash.toLowerCase()) throw new HttpError(409, 'Draft was already confirmed by a different transaction.');
      return { draftId, propertyId: draft.propertyId, status: 'confirmed', metadataHash: draft.metadataHash, transactionHash: draft.transactionHash };
    }
    let confirmed;
    try {
      confirmed = await this.chain.verifyPropertyTransaction(draft.operation, draft.targetPropertyId, transactionHash, {
        monthlyRentWei: draft.monthlyRentWei, metadataHash: draft.metadataHash, metadataURI: draft.metadataURI,
        title: draft.title, location: draft.location,
      });
    } catch { throw new HttpError(422, 'Blockchain confirmation failed. Supply a mined transaction that matches this draft and retry.'); }
    const finalProperty = {
      chainId: this.chainId, propertyId: confirmed.propertyId, ownerAddress: getAddress(confirmed.ownerAddress).toLowerCase(),
      title: draft.title, location: draft.location, description: draft.description, fullAddress: draft.fullAddress,
      monthlyRentWei: draft.monthlyRentWei, amenities: draft.amenities, contactNote: draft.contactNote, images: draft.images, documents: draft.documents,
      metadataHash: draft.metadataHash, metadataURI: draft.metadataURI, transactionHash: transactionHash.toLowerCase(),
      confirmedAt: new Date(), archived: false,
    };
    await this.repository.upsertProperty(this.chainId, confirmed.propertyId, finalProperty);
    await this.repository.confirmDraft(draftId, { ...finalProperty });
    return { draftId, propertyId: confirmed.propertyId, ownerAddress: confirmed.ownerAddress, status: 'confirmed', metadataHash: draft.metadataHash, transactionHash: transactionHash.toLowerCase() };
  }

  async list(offset: number, limit: number): Promise<Record<string, unknown>[]> {
    const records = await this.repository.listProperties(this.chainId, offset, limit);
    return records.map((record) => {
      const { ownerAddress, ...data } = publicProperty(record);
      return { ...data, ownerAddressAtConfirmation: ownerAddress };
    });
  }

  async get(propertyIdRaw: unknown, uploadDir: string, verifyFile: (directory: string, file: StoredFile) => Promise<string | null>): Promise<Record<string, unknown>> {
    const propertyId = validatePropertyId(propertyIdRaw);
    const record = await this.repository.findProperty(this.chainId, propertyId);
    if (!record || record.archived) throw new HttpError(404, 'Property metadata not found.');
    let chainProperty;
    try { chainProperty = await this.chain.getProperty(propertyId); } catch { throw new HttpError(502, 'Blockchain lookup failed. Check the configured local RPC and retry.'); }
    let nft;
    try { nft = await this.chain.getNftAssociation(propertyId); } catch { throw new HttpError(502, 'NFT ownership lookup failed. Check the configured local contract and RPC.'); }
    const storedImages: StoredImage[] = record.images ?? [];
    const fileHashes = await Promise.all(storedImages.map((image) => verifyFile(uploadDir, image)));
    const recalculatedImages = storedImages.map((image, index) => ({ ...image, sha256: fileHashes[index] ?? '0'.repeat(64) }));
    const storedDocuments: StoredDocument[] = record.documents ?? [];
    const documentHashes = await Promise.all(storedDocuments.map((document) => verifyFile(uploadDir, document)));
    const recalculatedDocuments = storedDocuments.map((document, index) => ({ ...document, sha256: documentHashes[index] ?? '0'.repeat(64) }));
    const calculatedHash = metadataHash({ ...record, images: recalculatedImages, documents: recalculatedDocuments });
    const fileHashesMatch = fileHashes.every((hash: string | null, index: number) => hash !== null && equalHashes(hash, storedImages[index]?.sha256 ?? ''))
      && documentHashes.every((hash: string | null, index: number) => hash !== null && equalHashes(hash, storedDocuments[index]?.sha256 ?? ''));
    const termsMatch = chainProperty.title === record.title && chainProperty.location === record.location
      && chainProperty.monthlyRent.toString() === record.monthlyRentWei && chainProperty.metadataURI === record.metadataURI;
    const ownerMatches = nft.tokenId === propertyId && chainProperty.owner.toLowerCase() === nft.ownerAddress.toLowerCase();
    const tokenUriMatches = nft.metadataURI === chainProperty.metadataURI;
    const verified = fileHashesMatch && termsMatch && ownerMatches && tokenUriMatches && equalHashes(calculatedHash, record.metadataHash) && equalHashes(calculatedHash, chainProperty.metadataHash);
    return {
      ...publicProperty(record),
      ownerAddress: chainProperty.owner,
      ownerAddressSource: 'blockchain',
      onChain: { ownerAddress: chainProperty.owner, monthlyRentWei: chainProperty.monthlyRent.toString(), metadataHash: chainProperty.metadataHash, metadataURI: chainProperty.metadataURI, isAvailable: chainProperty.isAvailable, activeAgreementId: chainProperty.activeAgreementId.toString() },
      verification: { verified, fileHashesMatch, termsMatch, ownerMatches, tokenUriMatches, storedHash: record.metadataHash, calculatedHash, onChainHash: chainProperty.metadataHash, message: verified ? 'Metadata, files, on-chain terms, NFT owner, and token URI match.' : 'Metadata, file bytes, on-chain terms, NFT owner, token URI, or hash do not match.' },
    };
  }

  async getNft(propertyIdRaw: unknown, uploadDir: string, verifyFile: (directory: string, file: StoredFile) => Promise<string | null>): Promise<Record<string, unknown>> {
    const propertyId = validatePropertyId(propertyIdRaw);
    let count: bigint;
    try { count = await this.chain.getPropertyCount(); }
    catch { throw new HttpError(502, 'Blockchain property lookup failed. Check the configured local RPC.'); }
    if (BigInt(propertyId) > count) {
      return {
        propertyId,
        hasNft: false,
        metadataRecordAvailable: false,
        associationVerified: false,
        integrity: { verified: false, message: 'This listing is not registered on the configured blockchain, so it has no property NFT yet.' },
        message: 'No property NFT is registered for this ID on the configured blockchain.',
        legalNotice: 'This NFT is a digital record in an educational prototype, not legal real-estate title.',
      };
    }

    let chainProperty;
    let nft;
    try {
      [chainProperty, nft] = await Promise.all([this.chain.getProperty(propertyId), this.chain.getNftAssociation(propertyId)]);
    } catch { throw new HttpError(502, 'NFT lookup failed. Check the configured local contract and RPC.'); }
    const associationVerified = nft.tokenId === propertyId
      && nft.ownerAddress.toLowerCase() === chainProperty.owner.toLowerCase()
      && nft.metadataURI === chainProperty.metadataURI;

    let metadataRecordAvailable = false;
    let integrity: Record<string, unknown> = {
      verified: false,
      message: 'No confirmed off-chain metadata record is available to verify against the on-chain SHA-256 hash.',
    };
    try {
      const record = await this.repository.findProperty(this.chainId, propertyId);
      if (record && !record.archived) {
        const verifiedProperty = await this.get(propertyId, uploadDir, verifyFile);
        metadataRecordAvailable = true;
        integrity = verifiedProperty.verification as Record<string, unknown>;
      }
    } catch {
      // The blockchain owner and NFT association remain readable during an off-chain metadata lookup failure.
    }
    return {
      propertyId,
      hasNft: true,
      tokenId: nft.tokenId,
      ownerAddress: nft.ownerAddress,
      metadataURI: nft.metadataURI,
      metadataHash: chainProperty.metadataHash,
      metadataRecordAvailable,
      associationVerified,
      integrity,
      legalNotice: 'This NFT is a digital record in an educational prototype, not legal real-estate title.',
    };
  }

  async getNftMetadata(draftId: string, uploadDir: string, verifyFile: (directory: string, file: StoredFile) => Promise<string | null>): Promise<Record<string, unknown>> {
    const draft = await this.repository.findDraft(draftId);
    if (!draft || draft.status !== 'confirmed' || !draft.propertyId) throw new HttpError(404, 'Confirmed NFT metadata not found.');
    const property = await this.get(draft.propertyId, uploadDir, verifyFile) as any;
    if (!property.verification.verified) throw new HttpError(409, 'NFT metadata does not currently pass integrity verification.');
    let nft;
    try { nft = await this.chain.getNftAssociation(draft.propertyId); }
    catch { throw new HttpError(502, 'NFT lookup failed. Check the configured local contract and RPC.'); }
    if (nft.tokenId !== draft.propertyId || nft.ownerAddress.toLowerCase() !== property.onChain.ownerAddress.toLowerCase() || nft.metadataURI !== draft.metadataURI) {
      throw new HttpError(409, 'NFT association does not match the confirmed metadata record.');
    }
    const metadata: Record<string, unknown> = {
      name: property.title,
      description: property.description,
      external_url: `${this.publicApiBaseUrl.replace(/\/$/, '')}/api/properties/${draft.propertyId}`,
      attributes: [
        { trait_type: 'Property ID', value: draft.propertyId },
        { trait_type: 'Token ID', value: nft.tokenId },
        { trait_type: 'Location', value: property.location },
        { trait_type: 'Monthly Rent (wei)', value: property.monthlyRentWei },
        { trait_type: 'Metadata SHA-256', value: property.metadataHash },
      ],
    };
    if (property.images?.[0]) metadata.image = `${this.publicApiBaseUrl.replace(/\/$/, '')}/uploads/${property.images[0].storageKey}`;
    return metadata;
  }

  async archive(propertyIdRaw: unknown, transactionHash: string): Promise<void> {
    const propertyId = validatePropertyId(propertyIdRaw);
    const existing = await this.repository.findProperty(this.chainId, propertyId);
    if (!existing) throw new HttpError(404, 'Property metadata not found.');
    try { await this.chain.verifyUnlistTransaction(propertyId, transactionHash); }
    catch { throw new HttpError(422, 'Archive confirmation failed. A mined owner unlisting transaction is required.'); }
    await this.repository.archiveProperty(this.chainId, propertyId);
  }

  async getDraft(draftId: string): Promise<Record<string, unknown>> {
    const draft = await this.repository.findDraft(draftId);
    if (!draft) throw new HttpError(404, 'Metadata draft not found.');
    return { ...publicProperty(draft), status: draft.status, operation: draft.operation, propertyId: draft.propertyId ?? draft.targetPropertyId };
  }
}

function parseMetadata(raw: unknown): ReturnType<typeof normalizeMetadata> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(400, 'metadata must be an object.');
  const object = raw as Record<string, unknown>;
  const allowed = new Set(['title', 'location', 'description', 'fullAddress', 'monthlyRentWei', 'amenities', 'contactNote', 'images', 'documents']);
  if (Object.keys(object).some((key) => !allowed.has(key))) throw new HttpError(400, 'metadata contains unsupported fields.');
  const text = (key: string, max: number, required: boolean): string | null => {
    const value = object[key];
    if (value == null && !required) return null;
    if (typeof value !== 'string' || (required && value.trim().length === 0) || value.length > max) throw new HttpError(400, `${key} must be ${required ? 'a non-empty' : 'a'} string of at most ${max} characters.`);
    return value;
  };
  const rent = object.monthlyRentWei;
  if (typeof rent !== 'string' || !/^[1-9][0-9]*$/.test(rent)) throw new HttpError(400, 'monthlyRentWei must be a positive decimal string in wei.');
  if (BigInt(rent) > (1n << 256n) - 1n) throw new HttpError(400, 'monthlyRentWei exceeds the contract uint256 limit.');
  let amenities: string[] = [];
  if (object.amenities !== undefined) {
    if (!Array.isArray(object.amenities) || object.amenities.length > 50 || object.amenities.some((x) => typeof x !== 'string' || x.length > 100)) throw new HttpError(400, 'amenities must be an array of at most 50 strings (100 characters each).');
    amenities = object.amenities as string[];
  }
  let images: StoredImage[] = [];
  if (object.images !== undefined) {
    if (!Array.isArray(object.images) || object.images.length > 10) throw new HttpError(400, 'images must be an array of at most 10 uploaded image records.');
    images = object.images.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new HttpError(400, 'Each image must be an uploaded image record.');
      const image = item as Record<string, unknown>;
      if (Object.keys(image).some((key) => !['storageKey', 'sha256', 'mimeType', 'sizeBytes'].includes(key)) || typeof image.storageKey !== 'string' || !/^[0-9a-f-]{36}\.(png|jpg|webp)$/i.test(image.storageKey) || typeof image.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(image.sha256) || !['image/png', 'image/jpeg', 'image/webp'].includes(String(image.mimeType)) || !Number.isInteger(image.sizeBytes) || Number(image.sizeBytes) <= 0 || Number(image.sizeBytes) > 5 * 1024 * 1024) throw new HttpError(400, 'Image metadata is invalid. Upload images through POST /api/uploads first.');
      return { storageKey: image.storageKey, sha256: image.sha256.toLowerCase(), mimeType: String(image.mimeType), sizeBytes: Number(image.sizeBytes) };
    });
  }
  let documents: StoredDocument[] = [];
  if (object.documents !== undefined) {
    if (!Array.isArray(object.documents) || object.documents.length > 5) throw new HttpError(400, 'documents must be an array of at most 5 uploaded PDF records.');
    documents = object.documents.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new HttpError(400, 'Each document must be an uploaded PDF record.');
      const document = item as Record<string, unknown>;
      if (Object.keys(document).some((key) => !['storageKey', 'sha256', 'mimeType', 'sizeBytes'].includes(key)) || typeof document.storageKey !== 'string' || !/^[0-9a-f-]{36}\.pdf$/i.test(document.storageKey) || typeof document.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(document.sha256) || document.mimeType !== 'application/pdf' || !Number.isInteger(document.sizeBytes) || Number(document.sizeBytes) <= 0 || Number(document.sizeBytes) > 5 * 1024 * 1024) throw new HttpError(400, 'Document metadata is invalid. Upload a PDF through POST /api/uploads first.');
      return { storageKey: document.storageKey, sha256: document.sha256.toLowerCase(), mimeType: 'application/pdf', sizeBytes: Number(document.sizeBytes) };
    });
  }
  return normalizeMetadata({ title: text('title', 500, true)!, location: text('location', 500, true)!, description: text('description', 10000, true)!, fullAddress: text('fullAddress', 500, false), monthlyRentWei: rent, amenities, contactNote: text('contactNote', 2000, false), images, documents });
}

function validatePropertyId(value: unknown): string {
  if (!(typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') || !/^[1-9][0-9]*$/.test(String(value))) throw new HttpError(400, 'propertyId must be a positive decimal integer.');
  return String(value);
}

function publicProperty(record: any): Record<string, unknown> {
  const { _id, __v, ...data } = record.toObject ? record.toObject() : record;
  return data;
}

