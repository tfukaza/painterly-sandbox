import {
  createModelAssetId,
  type ModelAssetId,
} from './ids.js';
import type { ProjectModelAssetV1 } from './types.js';

export const MAX_IMPORTED_MODEL_BYTES = 64 * 1024 * 1024;

export interface GlbInspection {
  version: number;
  declaredLength: number;
  materialSlots: Array<{ slot: number; name: string }>;
}

function uint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset]! |
    (bytes[offset + 1]! << 8) |
    (bytes[offset + 2]! << 16) |
    (bytes[offset + 3]! << 24)
  ) >>> 0;
}

export function inspectGlb(
  bytes: Uint8Array,
  actualByteLength = bytes.byteLength,
): GlbInspection {
  if (bytes.byteLength < 12) throw new Error('GLB files must contain a 12-byte header.');
  if (
    bytes[0] !== 0x67 ||
    bytes[1] !== 0x6c ||
    bytes[2] !== 0x54 ||
    bytes[3] !== 0x46
  ) {
    throw new Error('The selected file is not a GLB (missing glTF magic bytes).');
  }
  const version = uint32(bytes, 4);
  if (version !== 2) throw new Error(`Only glTF 2.0 GLB files are supported (found v${version}).`);
  const declaredLength = uint32(bytes, 8);
  if (declaredLength !== actualByteLength) {
    throw new Error(
      `GLB header declares ${declaredLength} bytes, but the file contains ${actualByteLength}.`,
    );
  }
  let materialSlots: Array<{ slot: number; name: string }> = [];
  if (bytes.byteLength >= 20) {
    const chunkLength = uint32(bytes, 12);
    const chunkType = uint32(bytes, 16);
    if (chunkType === 0x4e4f534a && chunkLength <= bytes.byteLength - 20) {
      try {
        const json = JSON.parse(
          new TextDecoder().decode(bytes.subarray(20, 20 + chunkLength)).replace(/\0+$/g, '').trim(),
        ) as { materials?: Array<{ name?: unknown }> };
        materialSlots = (json.materials ?? []).map((material, slot) => ({
          slot,
          name: typeof material?.name === 'string' && material.name.trim()
            ? material.name.trim()
            : `Material ${slot + 1}`,
        }));
      } catch {
        // Header validation remains useful even if optional JSON metadata is malformed.
      }
    }
  }
  return { version, declaredLength, materialSlots };
}

function decodedBase64Length(value: string): number | null {
  if (
    value.length === 0 ||
    value.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  ) return null;
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return (value.length / 4) * 3 - padding;
}

export function validateStoredModelAsset(asset: ProjectModelAssetV1): void {
  const decodedLength = decodedBase64Length(asset.contentBase64);
  if (decodedLength === null) throw new Error('Model content is not valid base64.');
  if (decodedLength !== asset.byteLength) {
    throw new Error(
      `Model ${asset.name} declares ${asset.byteLength} bytes but stores ${decodedLength}.`,
    );
  }
  const header = base64ToBytes(asset.contentBase64.slice(0, 16));
  inspectGlb(header, asset.byteLength);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new Error('Model content is not valid base64.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function modelNameFromFileName(fileName: string): string {
  const leaf = fileName.trim().split(/[\\/]/).at(-1) ?? '';
  const withoutExtension = leaf.replace(/\.glb$/i, '').trim();
  return withoutExtension || 'Imported model';
}

export function uniqueModelName(
  requested: string,
  existingNames: readonly string[],
): string {
  const base = requested.trim() || 'Imported model';
  const occupied = new Set(existingNames.map((name) => name.trim().toLocaleLowerCase()));
  if (!occupied.has(base.toLocaleLowerCase())) return base;
  let suffix = 2;
  while (occupied.has(`${base} ${suffix}`.toLocaleLowerCase())) suffix++;
  return `${base} ${suffix}`;
}

export function createModelAssetFromBytes(
  fileName: string,
  bytes: Uint8Array,
  options: {
    idFactory?: () => ModelAssetId;
    existingNames?: readonly string[];
  } = {},
): ProjectModelAssetV1 {
  if (!/\.glb$/i.test(fileName.trim())) {
    throw new Error('Choose a .glb file. External glTF sidecar files are not yet supported.');
  }
  if (bytes.byteLength > MAX_IMPORTED_MODEL_BYTES) {
    throw new Error(
      `GLB files must be ${MAX_IMPORTED_MODEL_BYTES / (1024 * 1024)} MB or smaller.`,
    );
  }
  const inspection = inspectGlb(bytes);
  const id = (options.idFactory ?? createModelAssetId)();
  return {
    id,
    name: uniqueModelName(
      modelNameFromFileName(fileName),
      options.existingNames ?? [],
    ),
    fileName: fileName.trim().split(/[\\/]/).at(-1) || 'model.glb',
    format: 'glb',
    byteLength: bytes.byteLength,
    contentBase64: bytesToBase64(bytes),
    materialSlots: inspection.materialSlots,
  };
}

export async function createModelAssetFromFile(
  file: File,
  options: {
    idFactory?: () => ModelAssetId;
    existingNames?: readonly string[];
  } = {},
): Promise<ProjectModelAssetV1> {
  if (file.size > MAX_IMPORTED_MODEL_BYTES) {
    throw new Error(
      `GLB files must be ${MAX_IMPORTED_MODEL_BYTES / (1024 * 1024)} MB or smaller.`,
    );
  }
  return createModelAssetFromBytes(
    file.name,
    new Uint8Array(await file.arrayBuffer()),
    options,
  );
}

export function modelAssetBytes(asset: ProjectModelAssetV1): Uint8Array {
  validateStoredModelAsset(asset);
  const bytes = base64ToBytes(asset.contentBase64);
  return bytes;
}
