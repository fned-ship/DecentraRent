import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { storeImage, verifyStoredImage } from '../src/services/storage.service.js';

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
