import type { MaterialGraphDoc } from '../materials/graph.js';
import type { MeadowEnvironmentConfig } from '../ui/environment/types.js';
import type { MeadowGraphDoc } from '../ui/graph/types.js';
import type {
  CameraId,
  AssetFolderId,
  MaterialAssetId,
  ModelAssetId,
  ProjectId,
  ScatterAssetId,
  SceneObjectId,
  TextureAssetId,
  TerrainLayerId,
  WaterBodyId,
} from './ids.js';

export const PROJECT_DOCUMENT_VERSION = 16 as const;
export const PROJECT_SCENE_VERSION = 6 as const;
export const PROJECT_TERRAIN_VERSION = 3 as const;
export const PROJECT_MODELS_VERSION = 2 as const;
export const PROJECT_MATERIALS_VERSION = 3 as const;
export const PROJECT_TEXTURES_VERSION = 1 as const;
export const PROJECT_SCATTER_VERSION = 1 as const;
export const PROJECT_ENVIRONMENT_VERSION = 1 as const;
export const PROJECT_CAMERAS_VERSION = 2 as const;
export const PROJECT_ASSET_LIBRARY_VERSION = 1 as const;

export type ProjectVector3 = [number, number, number];

export interface ProjectTransformV1 {
  position: ProjectVector3;
  rotation: ProjectVector3;
  scale: ProjectVector3;
}

export const BUILTIN_PRIMITIVE_MESH_KINDS = [
  'cube',
  'sphere',
  'cylinder',
] as const;

export type BuiltinPrimitiveMeshKind =
  (typeof BUILTIN_PRIMITIVE_MESH_KINDS)[number];

export const BUILTIN_SCENE_OBJECT_KINDS = [
  'editor-cube',
  ...BUILTIN_PRIMITIVE_MESH_KINDS,
] as const;

export type BuiltinSceneObjectKind =
  (typeof BUILTIN_SCENE_OBJECT_KINDS)[number];

export interface ProjectMaterialSlotV1 {
  slot: number;
  name: string;
  /** null keeps the material authored in the imported GLB. */
  materialId: MaterialAssetId | null;
}

export const REFLECTION_PROBE_RESOLUTIONS = [128, 256, 512] as const;
export type ReflectionProbeResolution =
  (typeof REFLECTION_PROBE_RESOLUTIONS)[number];

export const PLANAR_REFLECTION_RESOLUTION_SCALES = [0.25, 0.5, 1] as const;
export type PlanarReflectionResolutionScale =
  (typeof PLANAR_REFLECTION_RESOLUTION_SCALES)[number];

/** Local default sized for the one-unit starter primitives, not the whole terrain. */
export const DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS = 8;

export type ProjectReflectionProbeSourceV1 =
  | {
      kind: 'reflection-probe';
      shape: 'sphere';
      radius: number;
      resolution: ReflectionProbeResolution;
      priority: number;
    }
  | {
      kind: 'reflection-probe';
      shape: 'planar';
      size: [number, number];
      resolutionScale: PlanarReflectionResolutionScale;
      priority: number;
    };

export type ProjectPlaceableSceneSourceV1 =
  | { kind: 'builtin'; builtin: BuiltinSceneObjectKind }
  | { kind: 'model'; assetId: ModelAssetId };

export type ProjectSceneObjectSourceV1 =
  | ProjectPlaceableSceneSourceV1
  | ProjectReflectionProbeSourceV1
  | { kind: 'terrain' }
  | { kind: 'group' };

export interface ProjectSceneObjectV1 {
  id: SceneObjectId;
  name: string;
  parentId: SceneObjectId | null;
  /** Stable order among objects with the same parent. */
  order: number;
  visible: boolean;
  source: ProjectSceneObjectSourceV1;
  /** null selects the best containing spherical reflection probe automatically. */
  reflectionSourceId: SceneObjectId | null;
  /**
   * Scene transforms are world-space. Hierarchy is an authoring relationship;
   * reparenting therefore preserves the rendered pose without matrix baking.
   */
  transform: ProjectTransformV1;
  materialSlots: ProjectMaterialSlotV1[];
}

export interface ProjectSceneV1 {
  version: typeof PROJECT_SCENE_VERSION;
  rootObjectIds: SceneObjectId[];
  objects: Record<string, ProjectSceneObjectV1>;
  transformTool: 'move' | 'rotate' | 'scale';
}

export interface ProjectTerrainV1 {
  version: typeof PROJECT_TERRAIN_VERSION;
  kind: 'heightfield';
  size: [number, number];
  /** Vertices along each square edge. Must equal 2^n + 1. */
  resolution: number;
  /** Cells per independently addressable render chunk. */
  chunkSize: number;
  heightsBase64: string;
  holeMaskBase64: string;
  surfaceLayers: Array<{
    id: TerrainLayerId;
    name: string;
    color: string;
    textureId: TextureAssetId | null;
    /** World-space size of one texture repeat, in meters. */
    tileSize: number;
    /** Optional particle family controlled by this persisted paint mask. */
    purpose: 'surface' | 'grass' | 'shrubs';
  }>;
  /** One byte per height sample for every layer; weights are normalized at render time. */
  splatMaps: Record<string, string>;
  waterBodies: Array<{
    id: WaterBodyId;
    name: string;
    height: number;
    color: string;
    opacity: number;
    position: [number, number];
    size: [number, number];
  }>;
  lod: {
    levels: number;
    distanceScale: number;
  };
}

export interface ProjectModelAssetV1 {
  id: ModelAssetId;
  name: string;
  fileName: string;
  format: 'glb';
  byteLength: number;
  /** Inline only in live state and recovery; .painterly files lift this into a binary entry. */
  contentBase64: string;
  materialSlots: Array<{ slot: number; name: string }>;
}

export interface ProjectModelsV1 {
  version: typeof PROJECT_MODELS_VERSION;
  assets: Record<string, ProjectModelAssetV1>;
}

export interface ProjectMaterialAssetV1 {
  id: MaterialAssetId;
  name: string;
  graph: MaterialGraphDoc;
}

export interface ProjectTextureAssetV1 {
  id: TextureAssetId;
  name: string;
  fileName: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  byteLength: number;
  width: number;
  height: number;
  contentBase64: string;
}

export interface ProjectTexturesV1 {
  version: typeof PROJECT_TEXTURES_VERSION;
  assets: Record<string, ProjectTextureAssetV1>;
}

export interface ProjectMaterialsV1 {
  version: typeof PROJECT_MATERIALS_VERSION;
  assets: Record<string, ProjectMaterialAssetV1>;
}

export interface ProjectScatterAssetV1 {
  id: ScatterAssetId;
  name: string;
  graph: MeadowGraphDoc;
}

export interface ProjectScatterV1 {
  version: typeof PROJECT_SCATTER_VERSION;
  activeAssetId: ScatterAssetId;
  assets: Record<string, ProjectScatterAssetV1>;
}

export interface ProjectEnvironmentV1 {
  version: typeof PROJECT_ENVIRONMENT_VERSION;
  config: MeadowEnvironmentConfig;
}

export interface ProjectCameraV1 {
  id: CameraId;
  name: string;
  alpha: number;
  beta: number;
  radius: number;
  target: ProjectVector3;
  keyframes: Array<{
    id: string;
    time: number;
    alpha: number;
    beta: number;
    radius: number;
    target: ProjectVector3;
  }>;
}

export interface ProjectCamerasV1 {
  version: typeof PROJECT_CAMERAS_VERSION;
  activeCameraId: CameraId;
  cameras: Record<string, ProjectCameraV1>;
  render: {
    width: number;
    height: number;
    format: 'png' | 'jpeg';
    quality: number;
    fileName: string;
    duration: number;
    fps: number;
  };
}

export interface ProjectAssetFolderV1 {
  id: AssetFolderId;
  name: string;
  parentId: AssetFolderId | null;
  order: number;
}

export interface ProjectAssetLibraryV1 {
  version: typeof PROJECT_ASSET_LIBRARY_VERSION;
  folders: Record<string, ProjectAssetFolderV1>;
  /** Missing entries live at the project root. */
  assetFolders: Record<string, AssetFolderId>;
}

export interface ProjectDocumentV1 {
  formatVersion: typeof PROJECT_DOCUMENT_VERSION;
  id: ProjectId;
  name: string;
  scene: ProjectSceneV1;
  terrain: ProjectTerrainV1;
  models: ProjectModelsV1;
  materials: ProjectMaterialsV1;
  textures: ProjectTexturesV1;
  scatter: ProjectScatterV1;
  environment: ProjectEnvironmentV1;
  cameras: ProjectCamerasV1;
  assetLibrary: ProjectAssetLibraryV1;
}

export type ProjectDocument = ProjectDocumentV1;
