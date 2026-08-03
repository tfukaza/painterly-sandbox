import { createTextureAssetId, type TextureAssetId } from './ids.js';
import { base64ToBytes, bytesToBase64 } from './model-assets.js';
import type { ProjectTextureAssetV1 } from './types.js';

export const MAX_IMPORTED_TEXTURE_BYTES = 32 * 1024 * 1024;
export const TEXTURE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

function uniqueName(requested: string, existingNames: readonly string[]): string {
  const base = requested.trim() || 'Texture';
  const occupied = new Set(existingNames.map((name) => name.toLocaleLowerCase()));
  if (!occupied.has(base.toLocaleLowerCase())) return base;
  let suffix = 2;
  while (occupied.has(`${base} ${suffix}`.toLocaleLowerCase())) suffix++;
  return `${base} ${suffix}`;
}

function textureName(fileName: string): string {
  return (fileName.split(/[\\/]/).at(-1) ?? '')
    .replace(/\.(png|jpe?g|webp)$/i, '')
    .trim() || 'Texture';
}

function validateMagic(bytes: Uint8Array, mimeType: ProjectTextureAssetV1['mimeType']): void {
  const png = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 &&
    bytes[2] === 0x4e && bytes[3] === 0x47;
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp = bytes.length >= 12 && new TextDecoder().decode(bytes.subarray(0, 4)) === 'RIFF' &&
    new TextDecoder().decode(bytes.subarray(8, 12)) === 'WEBP';
  if ((mimeType === 'image/png' && !png) || (mimeType === 'image/jpeg' && !jpeg) ||
    (mimeType === 'image/webp' && !webp)) {
    throw new Error(`Texture bytes do not match ${mimeType}.`);
  }
}

export function createTextureAssetFromBytes(
  fileName: string,
  mimeType: ProjectTextureAssetV1['mimeType'],
  bytes: Uint8Array,
  width: number,
  height: number,
  options: { idFactory?: () => TextureAssetId; existingNames?: readonly string[] } = {},
): ProjectTextureAssetV1 {
  if (!TEXTURE_MIME_TYPES.includes(mimeType))
    throw new Error('Choose a PNG, JPEG, or WebP texture.');
  if (bytes.byteLength > MAX_IMPORTED_TEXTURE_BYTES)
    throw new Error('Textures must be 32 MB or smaller.');
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0)
    throw new Error('Texture dimensions must be positive integers.');
  validateMagic(bytes, mimeType);
  return {
    id: (options.idFactory ?? createTextureAssetId)(),
    name: uniqueName(textureName(fileName), options.existingNames ?? []),
    fileName: fileName.split(/[\\/]/).at(-1) || 'texture',
    mimeType,
    byteLength: bytes.byteLength,
    width,
    height,
    contentBase64: bytesToBase64(bytes),
  };
}

export function validateStoredTextureAsset(asset: ProjectTextureAssetV1): void {
  if (!TEXTURE_MIME_TYPES.includes(asset.mimeType)) throw new Error('Texture MIME type is unsupported.');
  const bytes = base64ToBytes(asset.contentBase64);
  if (bytes.byteLength !== asset.byteLength) throw new Error('Texture byte length does not match its payload.');
  if (bytes.byteLength > MAX_IMPORTED_TEXTURE_BYTES) throw new Error('Texture exceeds the 32 MB limit.');
  validateMagic(bytes, asset.mimeType);
  if (!Number.isInteger(asset.width) || asset.width <= 0 || !Number.isInteger(asset.height) || asset.height <= 0) {
    throw new Error('Texture dimensions must be positive integers.');
  }
}

export async function createTextureAssetFromFile(
  file: File,
  options: { idFactory?: () => TextureAssetId; existingNames?: readonly string[] } = {},
): Promise<ProjectTextureAssetV1> {
  if (!TEXTURE_MIME_TYPES.includes(file.type as ProjectTextureAssetV1['mimeType'])) {
    throw new Error('Choose a PNG, JPEG, or WebP texture.');
  }
  if (file.size > MAX_IMPORTED_TEXTURE_BYTES) throw new Error('Textures must be 32 MB or smaller.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const bitmap = await createImageBitmap(file);
  const asset = createTextureAssetFromBytes(
    file.name,
    file.type as ProjectTextureAssetV1['mimeType'],
    bytes,
    bitmap.width,
    bitmap.height,
    options,
  );
  bitmap.close();
  return asset;
}

export function textureAssetDataUrl(asset: ProjectTextureAssetV1): string {
  validateStoredTextureAsset(asset);
  return `data:${asset.mimeType};base64,${asset.contentBase64}`;
}
