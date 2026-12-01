import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { storeDocument, storeImage, verifyStoredDocument, verifyStoredImage } from '../src/services/storage.service.js';

test('uploads accept signature-checked image bytes, hash originals, and detect later file modification', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'decentrarent-upload-test-'));
  try {
    const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 1]);
    const stored = await storeImage(directory, bytes, 'image/png');
    assert.equal(stored.sha256.length, 64);
    assert.equal(await verifyStoredImage(directory, stored), stored.sha256);
    const storedPath = path.join(directory, stored.storageKey);
    const altered = Buffer.from(await readFile(storedPath));
    altered[altered.length - 1] = (altered.at(-1) ?? 0) ^ 0xff;
    await writeFile(storedPath, altered);
    assert.notEqual(await verifyStoredImage(directory, stored), stored.sha256);
    await assert.rejects(storeImage(directory, Buffer.from('not an image'), 'image/png'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('PDF storage validates file signature and detects modifications by digest', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'decentrarent-document-test-'));
  try {
    const bytes = Buffer.from('%PDF-1.7\nexample document bytes');
    const stored = await storeDocument(directory, bytes, 'application/pdf');
    assert.match(stored.storageKey, /^[0-9a-f-]{36}\.pdf$/i);
    assert.equal(await verifyStoredDocument(directory, stored), stored.sha256);
    await assert.rejects(storeDocument(directory, Buffer.from('not a PDF'), 'application/pdf'));
    await assert.rejects(storeDocument(directory, bytes, 'image/png'));
    const altered = Buffer.from(bytes);
    altered[altered.length - 1] = (altered.at(-1) ?? 0) ^ 1;
    await writeFile(path.join(directory, stored.storageKey), altered);
    assert.notEqual(await verifyStoredDocument(directory, stored), stored.sha256);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
