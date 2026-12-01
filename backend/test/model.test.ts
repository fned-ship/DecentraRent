import assert from 'node:assert/strict';
import test from 'node:test';
import { PropertyDraftModel, PropertyModel } from '../src/models/Property.js';

test('Mongo models constrain wei strings, hashes, state, and chain/property uniqueness', async () => {
  const indexes = PropertyModel.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.chainId === 1 && keys.propertyId === 1 && Boolean((options as any).unique)));
  const valid = new PropertyModel({
    chainId: '31337', propertyId: '1', ownerAddress: '0x1111111111111111111111111111111111111111',
    title: 'Flat', location: 'Tunis', description: 'Description', monthlyRentWei: '100', amenities: [], images: [],
    documents: [{ storageKey: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.pdf', sha256: 'a'.repeat(64), mimeType: 'application/pdf', sizeBytes: 12 }],
    metadataHash: `0x${'a'.repeat(64)}`, metadataURI: '', transactionHash: `0x${'1'.repeat(64)}`, confirmedAt: new Date(),
  });
  await valid.validate();
  const invalid = new PropertyDraftModel({
    draftId: 'draft', operation: 'create', chainId: '31337', title: 'Flat', location: 'Tunis', description: 'Description',
    monthlyRentWei: '0.1', metadataHash: 'bad', metadataURI: '',
  });
  await assert.rejects(invalid.validate());
});
