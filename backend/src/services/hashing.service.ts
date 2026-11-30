import { createHash, timingSafeEqual } from 'node:crypto';

export type PropertyMetadataInput = {
  title: string;
  location: string;
  description: string;
  fullAddress?: string | null;
  monthlyRentWei: string;
  amenities?: string[];
  contactNote?: string | null;
  images?: Array<{ storageKey: string; sha256: string; mimeType: string; sizeBytes: number }>;
};

export type NormalizedMetadata = Required<Omit<PropertyMetadataInput, 'images'>> & {
  images: NonNullable<PropertyMetadataInput['images']>;
};

function normalizeText(value: string): string {
  return value.normalize('NFC').trim();
}

export function normalizeMetadata(input: PropertyMetadataInput): NormalizedMetadata {
  const rent = input.monthlyRentWei;
  if (!/^[1-9][0-9]*$/.test(rent)) throw new Error('monthlyRentWei must be a positive decimal integer string (wei).');
  const images = (input.images ?? []).map((image) => ({
    storageKey: image.storageKey,
    sha256: image.sha256.toLowerCase(),
    mimeType: image.mimeType,
    sizeBytes: image.sizeBytes,
  }));
  return {
    title: normalizeText(input.title),
    location: normalizeText(input.location),
    description: normalizeText(input.description),
    fullAddress: input.fullAddress == null || input.fullAddress === '' ? null : normalizeText(input.fullAddress),
    monthlyRentWei: rent,
    amenities: (input.amenities ?? []).map(normalizeText),
    contactNote: input.contactNote == null || input.contactNote === '' ? null : normalizeText(input.contactNote),
    images,
  };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const object = value as Record<string, unknown>;
  const keys = Object.keys(object).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`).join(',')}}`;
}

export function canonicalMetadata(metadata: PropertyMetadataInput): string {
  const normalized = normalizeMetadata(metadata);
  const canonicalImages = normalized.images.map(({ sha256, mimeType, sizeBytes }) => ({ sha256, mimeType, sizeBytes }));
  return canonicalJson({ schemaVersion: 1, ...normalized, images: canonicalImages });
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export function metadataHash(metadata: PropertyMetadataInput): string {
  return `0x${sha256Hex(Buffer.from(canonicalMetadata(metadata), 'utf8'))}`;
}

export function equalHashes(left: string, right: string): boolean {
  if (!/^0x[0-9a-f]{64}$/i.test(left) || !/^0x[0-9a-f]{64}$/i.test(right)) return false;
  return timingSafeEqual(Buffer.from(left.slice(2).toLowerCase(), 'hex'), Buffer.from(right.slice(2).toLowerCase(), 'hex'));
}
