import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { metadataHash } from '../src/services/hashing.service.js';
import { PropertyService, type PropertyRepository } from '../src/services/property.service.js';
import type { ChainAdapter, ChainProperty, ConfirmedProperty } from '../src/services/blockchain.service.js';

const metadata = { title: 'Studio', location: 'Tunis', description: 'Central', monthlyRentWei: '500000000000000000' };
const owner = '0x1111111111111111111111111111111111111111';

class ApiMemoryRepository implements PropertyRepository {
  drafts = new Map<string, any>();
  properties = new Map<string, any>();
  async createDraft(value: Record<string, unknown>) { this.drafts.set(String(value.draftId), { ...value }); return this.drafts.get(String(value.draftId)); }
  async findDraft(id: string) { return this.drafts.get(id) ?? null; }
  async confirmDraft(id: string, property: Record<string, unknown>) { const draft = this.drafts.get(id); Object.assign(draft, { status: 'confirmed', propertyId: property.propertyId, transactionHash: property.transactionHash }); return draft; }
  async findProperty(chainId: string, propertyId: string) { return this.properties.get(`${chainId}:${propertyId}`) ?? null; }
  async upsertProperty(chainId: string, propertyId: string, value: Record<string, unknown>) { this.properties.set(`${chainId}:${propertyId}`, value); return value; }
  async listProperties(chainId: string, offset: number, limit: number) { return [...this.properties.values()].filter((p) => p.chainId === chainId && !p.archived).slice(offset, offset + limit); }
  async archiveProperty() {}
}

class ApiFakeChain implements ChainAdapter {
  property: ChainProperty = { owner, monthlyRent: 0n, metadataHash: `0x${'0'.repeat(64)}`, metadataURI: '', title: '', location: '', isAvailable: true, activeAgreementId: 0n };
  async getPropertyCount() { return 12n; }
  async getProperty() { return this.property; }
  async getNftAssociation(propertyId: string) { return { tokenId: propertyId, ownerAddress: this.property.owner, metadataURI: this.property.metadataURI }; }
  async verifyPropertyTransaction(_operation: 'create' | 'update', propertyId: string | null, transactionHash: string, expected: { monthlyRentWei: string; metadataHash: string; metadataURI: string; title: string; location: string }): Promise<ConfirmedProperty> {
    if (transactionHash !== `0x${'1'.repeat(64)}`) throw new Error('bad receipt');
    this.property = { ...this.property, monthlyRent: BigInt(expected.monthlyRentWei), metadataHash: expected.metadataHash, metadataURI: expected.metadataURI, title: expected.title, location: expected.location };
    return { ...this.property, propertyId: propertyId ?? '12', transactionHash, ownerAddress: owner };
  }
  async verifyUnlistTransaction() { return owner; }
}

test('REST API stages metadata, confirms a transaction, and verifies against chain', async (context) => {
  const chain = new ApiFakeChain();
  const service = new PropertyService(new ApiMemoryRepository(), chain, '31337', 'http://localhost:3001');
  const server = createApp(service, async () => ({ rpc: 'connected', chain: 'correct', contract: 'deployed', abi: 'available' })).listen(0);
  context.after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;

  const liveness = await fetch(`${base}/health/live`);
  assert.equal(liveness.status, 200);
  assert.deepEqual(await liveness.json(), { status: 'ok' });
  const health = await fetch(`${base}/health`);
  const healthBody = await health.json() as any;
  assert.equal(healthBody.api, 'ok');
  assert.ok(['connected', 'connecting', 'disconnected', 'disconnecting'].includes(healthBody.database));
  assert.deepEqual(healthBody.blockchain, { rpc: 'connected', chain: 'correct' });
  assert.equal(healthBody.contract, 'deployed');
  assert.equal(healthBody.abi, 'available');
  assert.equal(Object.hasOwn(healthBody, 'rpcUrl'), false, 'health response does not disclose endpoint configuration');

  const preflight = await fetch(`${base}/api/properties/12/nft`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const created = await fetch(`${base}/api/properties/drafts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation: 'create', metadata }) });
  assert.equal(created.status, 201);
  const draft = await created.json() as any;
  assert.equal(draft.metadataHash, metadataHash(metadata));
  assert.equal(draft.status, 'pending');

  const confirmed = await fetch(`${base}/api/properties/drafts/${draft.draftId}/confirm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transactionHash: `0x${'1'.repeat(64)}` }) });
  assert.equal(confirmed.status, 200);
  assert.equal((await confirmed.json() as any).propertyId, '12');

  const verification = await fetch(`${base}/api/properties/12/verify`);
  assert.equal(verification.status, 200);
  assert.equal((await verification.json() as any).verified, true);
  const nft = await fetch(`${base}/api/properties/12/nft`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(nft.status, 200);
  assert.equal(nft.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const nftBody = await nft.json() as any;
  assert.equal(nftBody.associationVerified, true);
  assert.equal(nftBody.metadataRecordAvailable, true);
  const previewNft = await fetch(`${base}/api/properties/13/nft`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(previewNft.status, 200);
  assert.equal((await previewNft.json() as any).hasNft, false);
  const nftMetadata = await fetch(`${base}${draft.metadataURI.replace('http://localhost:3001', '')}`);
  assert.equal(nftMetadata.status, 200);
  const standardizedMetadata = await nftMetadata.json() as any;
  assert.equal(standardizedMetadata.name, metadata.title);
  assert.deepEqual(standardizedMetadata.attributes.slice(0, 2).map((attribute: any) => attribute.value), ['12', '12']);
  const invalid = await fetch(`${base}/api/properties?limit=1000`);
  assert.equal(invalid.status, 400);
});
