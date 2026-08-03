export const RUNTIME_ID_KINDS = [
  'project',
  'object',
  'model',
  'material',
  'texture',
  'terrain-layer',
  'water',
  'scatter',
  'camera',
  'asset-folder',
] as const;

export type RuntimeIdKind = (typeof RUNTIME_ID_KINDS)[number];
export type RuntimeId<Kind extends RuntimeIdKind> = `${Kind}:${string}`;
export type ProjectId = RuntimeId<'project'>;
export type SceneObjectId = RuntimeId<'object'>;
export type ModelAssetId = RuntimeId<'model'>;
export type MaterialAssetId = RuntimeId<'material'>;
export type TextureAssetId = RuntimeId<'texture'>;
export type TerrainLayerId = RuntimeId<'terrain-layer'>;
export type WaterBodyId = RuntimeId<'water'>;
export type ScatterAssetId = RuntimeId<'scatter'>;
export type CameraId = RuntimeId<'camera'>;
export type AssetFolderId = RuntimeId<'asset-folder'>;
export type ProjectAssetId =
  | ModelAssetId
  | MaterialAssetId
  | TextureAssetId
  | ScatterAssetId;

const RUNTIME_ID_PATTERN = /^(project|object|model|material|texture|terrain-layer|water|scatter|camera|asset-folder):[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function isRuntimeId<Kind extends RuntimeIdKind>(
  value: unknown,
  kind: Kind,
): value is RuntimeId<Kind> {
  return (
    typeof value === 'string' &&
    value.startsWith(`${kind}:`) &&
    RUNTIME_ID_PATTERN.test(value)
  );
}

export function runtimeId<Kind extends RuntimeIdKind>(
  kind: Kind,
  localId: string,
): RuntimeId<Kind> {
  const value = `${kind}:${localId}`;
  if (!isRuntimeId(value, kind)) {
    throw new Error(`Invalid ${kind} id component "${localId}".`);
  }
  return value;
}

function fallbackUuid(): string {
  const random = Math.random().toString(36).slice(2);
  return `${Date.now().toString(36)}-${random}`;
}

export function createProjectId(): ProjectId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('project', uuid);
}

export function createSceneObjectId(): SceneObjectId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('object', uuid);
}

export function createModelAssetId(): ModelAssetId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('model', uuid);
}

export function createMaterialAssetId(): MaterialAssetId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('material', uuid);
}

export function createTextureAssetId(): TextureAssetId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('texture', uuid);
}

export function createTerrainLayerId(): TerrainLayerId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('terrain-layer', uuid);
}

export function createWaterBodyId(): WaterBodyId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('water', uuid);
}

export function createScatterAssetId(): ScatterAssetId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('scatter', uuid);
}

export function createCameraId(): CameraId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('camera', uuid);
}

export function createAssetFolderId(): AssetFolderId {
  const uuid = globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
  return runtimeId('asset-folder', uuid);
}

export const BUILTIN_SCENE_OBJECT_IDS = {
  terrain: runtimeId('object', 'terrain'),
  editorCube: runtimeId('object', 'editor-cube'),
  defaultCube: runtimeId('object', 'default-cube'),
  defaultReflectionProbe: runtimeId('object', 'default-reflection-probe'),
  primitiveCubeTemplate: runtimeId('object', 'primitive-cube-template'),
  primitiveSphereTemplate: runtimeId('object', 'primitive-sphere-template'),
  primitiveCylinderTemplate: runtimeId('object', 'primitive-cylinder-template'),
} as const;

export const BUILTIN_MATERIAL_ASSET_IDS = {
  ibrDiffuse: runtimeId('material', 'ibr-diffuse'),
  ibrSpecular: runtimeId('material', 'ibr-specular'),
  ibrGlossy: runtimeId('material', 'ibr-glossy'),
  ibrGlass: runtimeId('material', 'ibr-glass'),
} as const;

export const DEFAULT_SCATTER_ASSET_ID = runtimeId(
  'scatter',
  'illustration-meadow',
);

export const DEFAULT_CAMERA_ID = runtimeId('camera', 'viewport');

export const DEFAULT_TERRAIN_LAYER_IDS = {
  meadow: runtimeId('terrain-layer', 'meadow'),
  soil: runtimeId('terrain-layer', 'soil'),
  rock: runtimeId('terrain-layer', 'rock'),
} as const;
