import { ComputeWorkerPool } from '../compute/pool.js';
import { MAX_IMPORTED_MODEL_BYTES } from './model-assets.js';
import {
  MAX_IMPORTED_TEXTURE_BYTES,
  TEXTURE_MIME_TYPES,
} from './texture-assets.js';
import type { ProjectModelAssetV1, ProjectTextureAssetV1 } from './types.js';

const assetPool = new ComputeWorkerPool(1);

export async function createModelAssetFromFileInWorker(
  file: File,
  existingNames: readonly string[] = [],
): Promise<ProjectModelAssetV1> {
  if (file.size > MAX_IMPORTED_MODEL_BYTES)
    throw new Error(`GLB files must be ${MAX_IMPORTED_MODEL_BYTES / (1024 * 1024)} MB or smaller.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  return assetPool.run('asset:import-model', {
    fileName: file.name,
    bytes,
    existingNames: [...existingNames],
  }, [bytes.buffer]);
}

export async function createTextureAssetFromFileInWorker(
  file: File,
  existingNames: readonly string[] = [],
): Promise<ProjectTextureAssetV1> {
  const mimeType = file.type as ProjectTextureAssetV1['mimeType'];
  if (!TEXTURE_MIME_TYPES.includes(mimeType))
    throw new Error('Choose a PNG, JPEG, or WebP texture.');
  if (file.size > MAX_IMPORTED_TEXTURE_BYTES)
    throw new Error('Textures must be 32 MB or smaller.');
  const [buffer, bitmap] = await Promise.all([file.arrayBuffer(), createImageBitmap(file)]);
  const bytes = new Uint8Array(buffer);
  const width = bitmap.width;
  const height = bitmap.height;
  bitmap.close();
  return assetPool.run('asset:import-texture', {
    fileName: file.name,
    mimeType,
    bytes,
    width,
    height,
    existingNames: [...existingNames],
  }, [bytes.buffer]);
}
