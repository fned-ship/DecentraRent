import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalMetadata, equalHashes, metadataHash, sha256Hex } from '../src/services/hashing.service.js';

test('metadata hashing is deterministic across object key order', () => {
  const a = { title: 'Flat', location: 'Tunis', description: 'Bright', monthlyRentWei: '1000000000000000000', amenities: ['lift', 'balcony'] };
  const b = { amenities: ['lift', 'balcony'], monthlyRentWei: '1000000000000000000', description: 'Bright', location: 'Tunis', title: 'Flat' };
  assert.equal(canonicalMetadata(a), canonicalMetadata(b));
  assert.equal(metadataHash(a), metadataHash(b));
});

test('metadata changes alter the digest and optional values have explicit defaults', () => {
  const base = { title: 'Flat', location: 'Tunis', description: 'Bright', monthlyRentWei: '1' };
  assert.notEqual(metadataHash(base), metadataHash({ ...base, description: 'Changed' }));
  assert.equal(metadataHash(base), metadataHash({ ...base, amenities: [], images: [], contactNote: null, fullAddress: null }));
});

test('text normalization uses NFC, trimming, and UTF-8; files are SHA-256 over bytes', () => {
  const a = { title: ' Cafe\u0301 ', location: 'Tunis', description: 'Text', monthlyRentWei: '1' };
  const b = { ...a, title: 'Café' };
  assert.equal(metadataHash(a), metadataHash(b));
  assert.equal(sha256Hex(Buffer.from('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(equalHashes(`0x${'a'.repeat(64)}`, 'a'.repeat(64)), true, 'raw file digests and 0x-prefixed chain hashes compare consistently');
});

test('image storage keys do not affect metadata hash, but image bytes metadata does', () => {
  const base = { title: 'Flat', location: 'Tunis', description: 'Text', monthlyRentWei: '1' };
  const one = { storageKey: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png', sha256: 'a'.repeat(64), mimeType: 'image/png', sizeBytes: 12 };
  const two = { ...one, storageKey: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.png' };
  assert.equal(metadataHash({ ...base, images: [one] }), metadataHash({ ...base, images: [two] }));
  assert.notEqual(metadataHash({ ...base, images: [one] }), metadataHash({ ...base, images: [{ ...one, sha256: 'b'.repeat(64) }] }));
});

test('PDF integrity metadata is hashed while keeping pre-document metadata hashes compatible', () => {
  const base = { title: 'Flat', location: 'Tunis', description: 'Text', monthlyRentWei: '1' };
  const document = { storageKey: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.pdf', sha256: 'a'.repeat(64), mimeType: 'application/pdf' as const, sizeBytes: 32 };
  assert.match(canonicalMetadata(base), /"schemaVersion":1/);
  assert.equal(metadataHash(base), metadataHash({ ...base, documents: [] }));
  assert.equal(metadataHash(base), '0x1cfa1c5ea1f45f366e9f61ecf52a3f51d0955d33e5379566b86804dce124a88b', 'the original Phase 5 canonical digest remains unchanged');
  assert.match(canonicalMetadata({ ...base, documents: [document] }), /"schemaVersion":2/);
  assert.equal(metadataHash({ ...base, documents: [document] }), metadataHash({ ...base, documents: [{ ...document, storageKey: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.pdf' }] }));
  assert.notEqual(metadataHash({ ...base, documents: [document] }), metadataHash({ ...base, documents: [{ ...document, sha256: 'b'.repeat(64) }] }));
});
