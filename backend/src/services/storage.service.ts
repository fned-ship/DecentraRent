import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { sha256Hex } from './hashing.service.js';

const signatures: Record<string, (bytes: Buffer) => boolean> = {
  'image/png': (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  'image/jpeg': (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  'application/pdf': (b) => b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-',
};

const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf' };

export type StoredImage = { storageKey: string; sha256: string; mimeType: string; sizeBytes: number };
export type StoredDocument = { storageKey: string; sha256: string; mimeType: 'application/pdf'; sizeBytes: number };
export type StoredFile = StoredImage | StoredDocument;

async function storeFile(directory: string, buffer: Buffer, claimedMime: string): Promise<StoredImage> {
  if (!signatures[claimedMime]?.(buffer)) throw new Error('File bytes do not match an allowed image or PDF type.');
  const storageKey = `${randomUUID()}.${extensions[claimedMime]}`;
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, storageKey), buffer, { flag: 'wx' });
  return { storageKey, sha256: sha256Hex(buffer), mimeType: claimedMime, sizeBytes: buffer.length };
}

export async function storeImage(directory: string, buffer: Buffer, claimedMime: string): Promise<StoredImage> {
  if (!claimedMime.startsWith('image/') || !signatures[claimedMime]?.(buffer)) throw new Error('Only valid PNG, JPEG, and WebP image files are accepted.');
  return storeFile(directory, buffer, claimedMime);
}

export async function verifyStoredImage(directory: string, image: StoredImage): Promise<string | null> {
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/i.test(image.storageKey)) return null;
  try { return sha256Hex(await readFile(path.join(directory, image.storageKey))); } catch { return null; }
}

export async function storeDocument(directory: string, buffer: Buffer, claimedMime: string): Promise<StoredDocument> {
  if (claimedMime !== 'application/pdf' || !signatures[claimedMime]?.(buffer)) throw new Error('Only valid PDF documents are accepted.');
  const stored = await storeFile(directory, buffer, claimedMime);
  return { ...stored, mimeType: 'application/pdf' };
}

export async function verifyStoredDocument(directory: string, document: StoredDocument): Promise<string | null> {
  if (!/^[0-9a-f-]{36}\.pdf$/i.test(document.storageKey) || document.mimeType !== 'application/pdf') return null;
  try { return sha256Hex(await readFile(path.join(directory, document.storageKey))); } catch { return null; }
}
