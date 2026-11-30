import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { sha256Hex } from './hashing.service.js';

const signatures: Record<string, (bytes: Buffer) => boolean> = {
  'image/png': (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  'image/jpeg': (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export type StoredImage = { storageKey: string; sha256: string; mimeType: string; sizeBytes: number };

export async function storeImage(directory: string, buffer: Buffer, claimedMime: string): Promise<StoredImage> {
  if (!signatures[claimedMime]?.(buffer)) throw new Error('Only valid PNG, JPEG, and WebP image files are accepted.');
  const storageKey = `${randomUUID()}.${extensions[claimedMime]}`;
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, storageKey), buffer, { flag: 'wx' });
  return { storageKey, sha256: sha256Hex(buffer), mimeType: claimedMime, sizeBytes: buffer.length };
}

export async function verifyStoredImage(directory: string, image: StoredImage): Promise<string | null> {
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/i.test(image.storageKey)) return null;
  try { return sha256Hex(await readFile(path.join(directory, image.storageKey))); } catch { return null; }
}
