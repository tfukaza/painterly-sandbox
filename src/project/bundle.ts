import { isRuntimeId } from './ids.js';
import { migrateProjectDocument } from './migrations.js';
import {
  base64ToBytes,
  bytesToBase64,
  inspectGlb,
  MAX_IMPORTED_MODEL_BYTES,
} from './model-assets.js';
import {
  PROJECT_MODELS_VERSION,
  type ProjectDocument,
  type ProjectModelAssetV1,
} from './types.js';
import { validateProjectDocument } from './validate.js';

export const PROJECT_BUNDLE_VERSION = 1 as const;
export const PROJECT_BUNDLE_EXTENSION = '.painterly' as const;
export const PROJECT_BUNDLE_MIME_TYPE =
  'application/vnd.painterly-sandbox.project' as const;
export const MAX_PROJECT_BUNDLE_BYTES = 512 * 1024 * 1024;

const PROJECT_BUNDLE_FORMAT = 'painterly-project' as const;
const PROJECT_BUNDLE_HEADER_BYTES = 24;
const MAX_PROJECT_MANIFEST_BYTES = 16 * 1024 * 1024;
const PROJECT_BUNDLE_MAGIC = Uint8Array.of(
  0x50, 0x54, 0x4c, 0x59, 0x50, 0x52, 0x4a, 0x00,
); // PTLYPRJ\0

interface ProjectBundleAssetV1 {
  id: ProjectModelAssetV1['id'];
  name: string;
  fileName: string;
  format: 'glb';
  byteLength: number;
  entry: {
    path: string;
    offset: number;
    byteLength: number;
    checksum: number;
  };
}

interface ProjectBundleManifestV1 {
  format: typeof PROJECT_BUNDLE_FORMAT;
  bundleVersion: typeof PROJECT_BUNDLE_VERSION;
  project: Omit<ProjectDocument, 'models'>;
  models: {
    version: typeof PROJECT_MODELS_VERSION;
    assets: ProjectBundleAssetV1[];
  };
}

export interface DecodedProjectBundle {
  project: ProjectDocument;
  bundleVersion: typeof PROJECT_BUNDLE_VERSION;
  migratedFrom: number | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function uint32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function writeUint32(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value, true);
}

let checksumTable: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  checksumTable ??= new Uint32Array(256).map((_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) !== 0
        ? 0xedb88320 ^ (value >>> 1)
        : value >>> 1;
    }
    return value >>> 0;
  });
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    checksum = checksumTable[(checksum ^ byte) & 0xff]! ^ (checksum >>> 8);
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

function assertSafeSize(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new Error(`${label} must be a non-negative safe integer.`);
  }
  return value as number;
}

function manifestAssetPath(id: ProjectModelAssetV1['id']): string {
  return `models/${encodeURIComponent(id)}.glb`;
}

export function encodeProjectBundle(project: ProjectDocument): Uint8Array {
  const validation = validateProjectDocument(project);
  if (!validation.ok) {
    throw new Error(
      `Cannot save an invalid project: ${validation.issues.join(' ')}`,
    );
  }
  const validated = validation.project;
  const assets = Object.values(validated.models.assets).sort((left, right) =>
    left.id.localeCompare(right.id),
  );
  const payloadLength = assets.reduce((total, asset) => {
    const next = total + asset.byteLength;
    if (!Number.isSafeInteger(next) || next > MAX_PROJECT_BUNDLE_BYTES) {
      throw new Error('Project model payload exceeds the 512 MB bundle limit.');
    }
    return next;
  }, 0);
  const payloadParts: Uint8Array[] = [];
  const manifestAssets: ProjectBundleAssetV1[] = [];
  let payloadOffset = 0;
  for (const asset of assets) {
    const bytes = base64ToBytes(asset.contentBase64);
    inspectGlb(bytes);
    payloadParts.push(bytes);
    manifestAssets.push({
      id: asset.id,
      name: asset.name,
      fileName: asset.fileName,
      format: asset.format,
      byteLength: asset.byteLength,
      entry: {
        path: manifestAssetPath(asset.id),
        offset: payloadOffset,
        byteLength: bytes.byteLength,
        checksum: crc32(bytes),
      },
    });
    payloadOffset += bytes.byteLength;
  }

  const cloned = structuredClone(validated);
  const { models: _models, ...projectWithoutModels } = cloned;
  const manifest: ProjectBundleManifestV1 = {
    format: PROJECT_BUNDLE_FORMAT,
    bundleVersion: PROJECT_BUNDLE_VERSION,
    project: projectWithoutModels,
    models: {
      version: PROJECT_MODELS_VERSION,
      assets: manifestAssets,
    },
  };
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  if (manifestBytes.byteLength > MAX_PROJECT_MANIFEST_BYTES) {
    throw new Error('Project manifest exceeds the 16 MB bundle limit.');
  }
  const totalLength = PROJECT_BUNDLE_HEADER_BYTES +
    manifestBytes.byteLength + payloadLength;
  if (totalLength > MAX_PROJECT_BUNDLE_BYTES) {
    throw new Error('Project bundle exceeds the 512 MB limit.');
  }
  const bundle = new Uint8Array(totalLength);
  bundle.set(PROJECT_BUNDLE_MAGIC, 0);
  const header = new DataView(bundle.buffer, 0, PROJECT_BUNDLE_HEADER_BYTES);
  writeUint32(header, 8, PROJECT_BUNDLE_VERSION);
  writeUint32(header, 12, manifestBytes.byteLength);
  writeUint32(header, 16, payloadLength);
  writeUint32(header, 20, crc32(manifestBytes));
  bundle.set(manifestBytes, PROJECT_BUNDLE_HEADER_BYTES);
  let offset = PROJECT_BUNDLE_HEADER_BYTES + manifestBytes.byteLength;
  for (const bytes of payloadParts) {
    bundle.set(bytes, offset);
    offset += bytes.byteLength;
  }
  return bundle;
}

function parseManifest(bytes: Uint8Array): ProjectBundleManifestV1 {
  let candidate: unknown;
  try {
    candidate = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    ) as unknown;
  } catch (error) {
    throw new Error(
      `Project manifest is not valid UTF-8 JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const manifest = record(candidate);
  if (!manifest) throw new Error('Project manifest must be an object.');
  if (manifest.format !== PROJECT_BUNDLE_FORMAT) {
    throw new Error('The selected file is not a Painterly Sandbox project.');
  }
  if (manifest.bundleVersion !== PROJECT_BUNDLE_VERSION) {
    throw new Error(
      `Project bundle v${String(manifest.bundleVersion)} is not supported by this version of Painterly Sandbox.`,
    );
  }
  if (!record(manifest.project)) {
    throw new Error('Project manifest is missing its project document.');
  }
  const models = record(manifest.models);
  if (!models || models.version !== PROJECT_MODELS_VERSION) {
    throw new Error('Project manifest has an unsupported model library.');
  }
  if (!Array.isArray(models.assets)) {
    throw new Error('Project manifest model assets must be an array.');
  }
  return candidate as ProjectBundleManifestV1;
}

export function decodeProjectBundle(source: Uint8Array): DecodedProjectBundle {
  if (source.byteLength < PROJECT_BUNDLE_HEADER_BYTES) {
    throw new Error('Project bundle is truncated before its header.');
  }
  if (source.byteLength > MAX_PROJECT_BUNDLE_BYTES) {
    throw new Error('Project bundle exceeds the 512 MB limit.');
  }
  for (const [index, byte] of PROJECT_BUNDLE_MAGIC.entries()) {
    if (source[index] !== byte) {
      throw new Error('The selected file is not a Painterly Sandbox project.');
    }
  }
  const header = new DataView(
    source.buffer,
    source.byteOffset,
    PROJECT_BUNDLE_HEADER_BYTES,
  );
  const bundleVersion = uint32(header, 8);
  if (bundleVersion !== PROJECT_BUNDLE_VERSION) {
    throw new Error(
      `Project bundle v${bundleVersion} is not supported by this version of Painterly Sandbox.`,
    );
  }
  const manifestLength = uint32(header, 12);
  const payloadLength = uint32(header, 16);
  if (manifestLength === 0 || manifestLength > MAX_PROJECT_MANIFEST_BYTES) {
    throw new Error('Project manifest length is invalid.');
  }
  const expectedLength = PROJECT_BUNDLE_HEADER_BYTES +
    manifestLength + payloadLength;
  if (expectedLength !== source.byteLength) {
    throw new Error(
      `Project bundle declares ${expectedLength} bytes but contains ${source.byteLength}.`,
    );
  }
  const manifestBytes = source.subarray(
    PROJECT_BUNDLE_HEADER_BYTES,
    PROJECT_BUNDLE_HEADER_BYTES + manifestLength,
  );
  if (crc32(manifestBytes) !== uint32(header, 20)) {
    throw new Error('Project manifest checksum does not match.');
  }
  const manifest = parseManifest(manifestBytes);
  const payload = source.subarray(PROJECT_BUNDLE_HEADER_BYTES + manifestLength);
  const assets = manifest.models.assets
    .map((value, index) => {
      const asset = record(value);
      if (!asset) {
        throw new Error(`Project bundle model entry ${index} must be an object.`);
      }
      const entry = record(asset.entry);
      if (!entry) {
        throw new Error(`Project bundle model entry ${index} has no binary entry.`);
      }
      return {
        asset: value,
        entry,
        offset: assertSafeSize(entry.offset, `model entry ${index} offset`),
      };
    })
    .sort((left, right) => left.offset - right.offset);
  const paths = new Set<string>();
  const ids = new Set<string>();
  let expectedOffset = 0;
  const modelRecords: ProjectDocument['models']['assets'] = {};
  for (const { asset, entry, offset } of assets) {
    if (!isRuntimeId(asset.id, 'model') || ids.has(asset.id)) {
      throw new Error(`Project bundle model id ${String(asset.id)} is invalid or duplicated.`);
    }
    ids.add(asset.id);
    if (
      typeof asset.name !== 'string' ||
      !asset.name.trim() ||
      typeof asset.fileName !== 'string' ||
      !/\.glb$/i.test(asset.fileName.trim()) ||
      asset.format !== 'glb'
    ) {
      throw new Error(`Project bundle model ${asset.id} metadata is invalid.`);
    }
    const path = entry.path;
    if (
      typeof path !== 'string' ||
      path !== manifestAssetPath(asset.id) ||
      paths.has(path)
    ) {
      throw new Error(`Project bundle model ${asset.id} has an invalid entry path.`);
    }
    paths.add(path);
    const byteLength = assertSafeSize(entry.byteLength, `${path} length`);
    const declaredByteLength = assertSafeSize(
      asset.byteLength,
      `${path} declared length`,
    );
    const checksum = assertSafeSize(entry.checksum, `${path} checksum`);
    if (offset !== expectedOffset) {
      throw new Error(`${path} is not contiguous with the preceding bundle entry.`);
    }
    if (
      byteLength !== declaredByteLength ||
      byteLength < 12 ||
      byteLength > MAX_IMPORTED_MODEL_BYTES ||
      offset + byteLength > payload.byteLength
    ) {
      throw new Error(`${path} has an invalid byte range.`);
    }
    const bytes = payload.subarray(offset, offset + byteLength);
    if (crc32(bytes) !== checksum) {
      throw new Error(`${path} checksum does not match.`);
    }
    inspectGlb(bytes);
    modelRecords[asset.id] = {
      id: asset.id,
      name: asset.name,
      fileName: asset.fileName,
      format: asset.format,
      byteLength,
      contentBase64: bytesToBase64(bytes),
    };
    expectedOffset += byteLength;
  }
  if (expectedOffset !== payload.byteLength) {
    throw new Error('Project bundle contains unreferenced binary payload bytes.');
  }
  const project = structuredClone(manifest.project) as unknown as Record<
    string,
    unknown
  >;
  project.models = {
    version: manifest.models.version,
    assets: modelRecords,
  };
  const migration = migrateProjectDocument(project);
  if (!migration.ok) {
    const details = migration.issues?.length
      ? ` ${migration.issues.join(' ')}`
      : '';
    throw new Error(`Project document could not be opened: ${migration.message}${details}`);
  }
  return {
    project: migration.project,
    bundleVersion: PROJECT_BUNDLE_VERSION,
    migratedFrom: migration.migratedFrom,
  };
}

export async function decodeProjectBundleFile(
  file: File,
): Promise<DecodedProjectBundle> {
  if (!file.name.toLocaleLowerCase().endsWith(PROJECT_BUNDLE_EXTENSION)) {
    throw new Error(`Choose a ${PROJECT_BUNDLE_EXTENSION} project file.`);
  }
  if (file.size > MAX_PROJECT_BUNDLE_BYTES) {
    throw new Error('Project bundle exceeds the 512 MB limit.');
  }
  return decodeProjectBundle(new Uint8Array(await file.arrayBuffer()));
}

export function projectBundleFileName(projectName: string): string {
  const base = projectName
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 96) || 'Untitled';
  return `${base}${PROJECT_BUNDLE_EXTENSION}`;
}
