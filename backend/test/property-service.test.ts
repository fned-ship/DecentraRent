import assert from 'node:assert/strict';
import test from 'node:test';
import { metadataHash, sha256Hex, type PropertyMetadataInput } from '../src/services/hashing.service.js';
import { HttpError, PropertyService, type PropertyRepository } from '../src/services/property.service.js';
import type { ChainAdapter, ChainProperty, ConfirmedProperty } from '../src/services/blockchain.service.js';

class MemoryRepository implements PropertyRepository {
  drafts = new Map<string, any>();
  properties = new Map<string, any>();
  async createDraft(value: Record<string, unknown>) { this.drafts.set(String(value.draftId), { ...value, createdAt: new Date() }); return this.drafts.get(String(value.draftId)); }
  async findDraft(id: string) { return this.drafts.get(id) ?? null; }
  async confirmDraft(id: string, property: Record<string, unknown>) { const draft = this.drafts.get(id); Object.assign(draft, { status: 'confirmed', propertyId: property.propertyId, transactionHash: property.transactionHash }); return draft; }
  async findProperty(chainId: string, propertyId: string) { return this.properties.get(`${chainId}:${propertyId}`) ?? null; }
  async upsertProperty(chainId: string, propertyId: string, property: Record<string, unknown>) { this.properties.set(`${chainId}:${propertyId}`, { ...property }); return property; }
  async listProperties(chainId: string) { return [...this.properties.values()].filter((p) => p.chainId === chainId && !p.archived); }
  async archiveProperty(chainId: string, propertyId: string) { const p = this.properties.get(`${chainId}:${propertyId}`); if (p) p.archived = true; }
}

const owner = '0x1111111111111111111111111111111111111111';
const input: PropertyMetadataInput = { title: 'Flat', location: 'Tunis', description: 'Sunny home', monthlyRentWei: '1000000000000000000', amenities: ['lift'] };

class FakeChain implements ChainAdapter {
  property: ChainProperty = { owner, monthlyRent: 1_000_000_000_000_000_000n, metadataHash: metadataHash(input), metadataURI: '', title: 'Flat', location: 'Tunis', isAvailable: true, activeAgreementId: 0n };
  async getPropertyCount() { return 7n; }
  async getProperty() { return this.property; }
  async getNftAssociation(propertyId: string) { return { tokenId: propertyId, ownerAddress: this.property.owner, metadataURI: this.property.metadataURI }; }
  async verifyPropertyTransaction(operation: 'create' | 'update', propertyId: string | null, transactionHash: string, expected: { monthlyRentWei: string; metadataHash: string; metadataURI: string; title: string; location: string }): Promise<ConfirmedProperty> {
    if (transactionHash !== `0x${'1'.repeat(64)}`) throw new Error('receipt is not confirmed');
    this.property = { ...this.property, owner, monthlyRent: BigInt(expected.monthlyRentWei), metadataHash: expected.metadataHash, metadataURI: expected.metadataURI, title: expected.title, location: expected.location };
    return { ...this.property, propertyId: propertyId ?? '7', transactionHash, ownerAddress: owner };
  }
  async verifyUnlistTransaction() { return owner.toLowerCase(); }
}

function setup() {
  const repository = new MemoryRepository();
  const chain = new FakeChain();
  const service = new PropertyService(repository, chain, '31337', 'http://localhost:3001');
  return { repository, chain, service };
}

test('draft remains pending until a verified chain transaction confirms it', async () => {
  const { repository, service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  assert.equal(draft.status, 'pending');
  assert.equal(repository.properties.size, 0);
  const result = await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  assert.equal(result.status, 'confirmed');
  assert.equal(result.propertyId, '7');
  assert.equal(repository.properties.size, 1);
});

test('failed confirmation does not create a property record', async () => {
  const { repository, service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await assert.rejects(service.confirmDraft(String(draft.draftId), `0x${'2'.repeat(64)}`), (error: unknown) => error instanceof HttpError && error.statusCode === 422);
  assert.equal(repository.properties.size, 0);
  assert.equal(repository.drafts.get(String(draft.draftId)).status, 'pending');
});

test('verification returns false when off-chain metadata changes', async () => {
  const { repository, service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  const record = repository.properties.get('31337:7');
  record.description = 'tampered';
  const result = await service.get('7', 'unused', async () => null) as any;
  assert.equal(result.verification.verified, false);
});

test('verification fails if duplicated on-chain property terms diverge from the confirmed record', async () => {
  const { repository, chain, service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  chain.property.monthlyRent += 1n;
  const result = await service.get('7', 'unused', async () => null) as any;
  assert.equal(result.verification.termsMatch, false);
  assert.equal(result.verification.verified, false);
});

test('PDF documents are persisted and included in file and metadata integrity checks', async () => {
  const { repository, service } = setup();
  const bytes = Buffer.from('%PDF-1.7 test bytes');
  const metadata: PropertyMetadataInput = {
    ...input,
    documents: [{ storageKey: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.pdf', sha256: sha256Hex(bytes), mimeType: 'application/pdf', sizeBytes: bytes.length }],
  };
  const draft = await service.createDraft({ operation: 'create', metadata });
  await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  assert.deepEqual(repository.properties.get('31337:7').documents, metadata.documents);
  const valid = await service.get('7', 'unused', async (_dir, file) => {
    return file.mimeType === 'application/pdf' ? metadata.documents![0]!.sha256 : null;
  }) as any;
  assert.equal(valid.verification.verified, true, JSON.stringify(valid.verification));
  assert.equal(valid.verification.fileHashesMatch, true);
  const missing = await service.get('7', 'unused', async () => null) as any;
  assert.equal(missing.verification.verified, false);
  assert.equal(missing.verification.fileHashesMatch, false);
});

test('NFT read API verifies token ownership, token URI, and standard metadata identity fields', async () => {
  const { service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  const nft = await service.getNft('7', 'unused', async () => null) as any;
  assert.equal(nft.hasNft, true);
  assert.equal(nft.tokenId, '7');
  assert.equal(nft.associationVerified, true);
  assert.equal(nft.metadataRecordAvailable, true);
  const json = await service.getNftMetadata(String(draft.draftId), 'unused', async () => null) as any;
  assert.equal(json.name, input.title);
  assert.equal(json.attributes[0].value, '7');
  assert.equal(json.attributes[1].value, '7');
});

test('NFT ownership remains readable from chain when confirmed Mongo metadata is absent', async () => {
  const { service } = setup();
  const nft = await service.getNft('7', 'unused', async () => null) as any;
  assert.equal(nft.hasNft, true);
  assert.equal(nft.tokenId, '7');
  assert.equal(nft.ownerAddress, owner);
  assert.equal(nft.associationVerified, true);
  assert.equal(nft.metadataRecordAvailable, false);
  assert.equal(nft.integrity.verified, false);
});

test('NFT lookup returns a normal no-NFT state for preview IDs not registered on chain', async () => {
  const { service } = setup();
  const nft = await service.getNft('8', 'unused', async () => null) as any;
  assert.equal(nft.hasNft, false);
  assert.equal(nft.metadataRecordAvailable, false);
  assert.match(nft.message, /No property NFT is registered/);
});

test('valid NFT transfer changes the authoritative owner without invalidating metadata integrity', async () => {
  const { repository, chain, service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  const transferredTo = '0x2222222222222222222222222222222222222222';
  chain.property = { ...chain.property, owner: transferredTo };
  const property = await service.get('7', 'unused', async () => null) as any;
  assert.equal(property.ownerAddress, transferredTo);
  assert.equal(property.ownerAddressSource, 'blockchain');
  assert.equal(property.verification.verified, true);
  const listing = await service.list(0, 20) as any[];
  assert.equal(listing[0].ownerAddress, undefined);
  assert.equal(listing[0].ownerAddressAtConfirmation, owner.toLowerCase());
  assert.equal(repository.properties.size, 1);
});

test('malformed rent and unconfirmed drafts are rejected', async () => {
  const { repository, service } = setup();
  await assert.rejects(service.createDraft({ operation: 'create', metadata: { ...input, monthlyRentWei: '1.5' } }), (error: unknown) => error instanceof HttpError && error.statusCode === 400);
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await assert.rejects(service.confirmDraft(String(draft.draftId), 'not-a-hash'), (error: unknown) => error instanceof HttpError && error.statusCode === 422);
  assert.equal(repository.properties.size, 0);
});

test('archive requires a verified unlist and hides metadata from listings', async () => {
  const { service } = setup();
  const draft = await service.createDraft({ operation: 'create', metadata: input });
  await service.confirmDraft(String(draft.draftId), `0x${'1'.repeat(64)}`);
  await service.archive('7', `0x${'1'.repeat(64)}`);
  assert.deepEqual(await service.list(0, 20), []);
});
