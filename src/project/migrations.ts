import {
  PROJECT_CAMERAS_VERSION,
  PROJECT_ASSET_LIBRARY_VERSION,
  PROJECT_DOCUMENT_VERSION,
  PROJECT_ENVIRONMENT_VERSION,
  PROJECT_MATERIALS_VERSION,
  PROJECT_MODELS_VERSION,
  PROJECT_SCATTER_VERSION,
  PROJECT_SCENE_VERSION,
  PROJECT_TERRAIN_VERSION,
  PROJECT_TEXTURES_VERSION,
  type ProjectDocument,
} from './types.js';
import { createMaterialGraph } from '../materials/graph.js';
import { validateProjectDocument } from './validate.js';
import { createDefaultTerrain } from '../terrain/heightfield.js';
import {
  migrateLegacyMaterialDefinition,
  migrateLegacyMaterialGraph,
  migrateMeadowGraphToV40,
} from './legacy-conversion.js';

export type ProjectMigrationErrorCode =
  | 'invalid-root'
  | 'unsupported-future-version'
  | 'missing-migration'
  | 'migration-failed'
  | 'invalid-document';

export type ProjectMigrationResult =
  | {
      ok: true;
      project: ProjectDocument;
      migratedFrom: number | null;
    }
  | {
      ok: false;
      code: ProjectMigrationErrorCode;
      message: string;
      issues?: string[];
      sourceVersion?: number;
    };

type ProjectMigration = (candidate: Record<string, unknown>) => unknown;

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function addSectionVersion(
  candidate: Record<string, unknown>,
  key: string,
  version: number,
): void {
  const section = object(candidate[key]);
  if (section && section.version === undefined) section.version = version;
}

// Version 0 was the pre-release project-document draft: it had the same
// section contents but no independent section versions. Keeping this small
// migration exercises the forward-only registry before a user-authored v1
// project exists in the wild.
const migrateV0ToV1: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  addSectionVersion(candidate, 'scene', 1);
  addSectionVersion(candidate, 'terrain', PROJECT_TERRAIN_VERSION);
  addSectionVersion(candidate, 'materials', PROJECT_MATERIALS_VERSION);
  addSectionVersion(candidate, 'scatter', PROJECT_SCATTER_VERSION);
  addSectionVersion(candidate, 'environment', PROJECT_ENVIRONMENT_VERSION);
  addSectionVersion(candidate, 'cameras', PROJECT_CAMERAS_VERSION);
  candidate.formatVersion = 1;
  return candidate;
};

const migrateV1ToV2: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const scene = object(candidate.scene);
  const objects = scene ? object(scene.objects) : null;
  if (scene) scene.version = PROJECT_SCENE_VERSION;
  if (objects) {
    const siblingOrder = new Map<string, number>();
    for (const value of Object.values(objects)) {
      const sceneObject = object(value);
      if (!sceneObject) continue;
      const parentKey = typeof sceneObject.parentId === 'string'
        ? sceneObject.parentId
        : '__root__';
      sceneObject.order = siblingOrder.get(parentKey) ?? 0;
      siblingOrder.set(parentKey, (siblingOrder.get(parentKey) ?? 0) + 1);
    }
  }
  candidate.formatVersion = 2;
  return candidate;
};

const migrateV2ToV3: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const scene = object(candidate.scene);
  if (scene) scene.version = PROJECT_SCENE_VERSION;
  const models = object(candidate.models);
  if (models) {
    models.version = PROJECT_MODELS_VERSION;
    if (!object(models.assets)) models.assets = {};
  } else {
    candidate.models = {
      version: PROJECT_MODELS_VERSION,
      assets: {},
    };
  }
  candidate.formatVersion = 3;
  return candidate;
};

const migrateV3ToV4: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const materials = object(candidate.materials);
  const assets = materials ? object(materials.assets) : null;
  if (materials) materials.version = PROJECT_MATERIALS_VERSION;
  if (assets) {
    for (const value of Object.values(assets)) {
      const asset = object(value);
      const definition = asset ? object(asset.definition) : null;
      if (!asset || !definition) continue;
      asset.name = typeof definition.name === 'string' ? definition.name : 'Material';
      const migratedDefinition = migrateLegacyMaterialDefinition(definition);
      if (migratedDefinition) asset.graph = createMaterialGraph(migratedDefinition);
      delete asset.definition;
    }
  }
  const models = object(candidate.models);
  const modelAssets = models ? object(models.assets) : null;
  if (models) models.version = PROJECT_MODELS_VERSION;
  if (modelAssets) {
    for (const value of Object.values(modelAssets)) {
      const asset = object(value);
      if (asset && !Array.isArray(asset.materialSlots)) asset.materialSlots = [];
    }
  }
  const scene = object(candidate.scene);
  const sceneObjects = scene ? object(scene.objects) : null;
  if (scene) scene.version = PROJECT_SCENE_VERSION;
  if (sceneObjects) {
    for (const value of Object.values(sceneObjects)) {
      const sceneObject = object(value);
      if (!sceneObject || !Array.isArray(sceneObject.materialSlots)) continue;
      sceneObject.materialSlots = sceneObject.materialSlots.map((value, index) => {
        const slot = object(value);
        if (!slot) return value;
        return {
          ...slot,
          name: typeof slot.name === 'string' && slot.name.trim()
            ? slot.name
            : `Material ${index + 1}`,
        };
      });
    }
  }
  candidate.textures = {
    version: PROJECT_TEXTURES_VERSION,
    assets: {},
  };
  candidate.formatVersion = 4;
  return candidate;
};

const migrateV4ToV5: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const terrain = object(candidate.terrain);
  const rawSize = Array.isArray(terrain?.size) ? terrain.size : [256, 256];
  const width = typeof rawSize[0] === 'number' && rawSize[0] > 0 ? rawSize[0] : 256;
  const depth = typeof rawSize[1] === 'number' && rawSize[1] > 0 ? rawSize[1] : 256;
  const height = typeof terrain?.height === 'number' && Number.isFinite(terrain.height)
    ? terrain.height
    : 0;
  candidate.terrain = createDefaultTerrain([width, depth], height);
  candidate.formatVersion = 5;
  return candidate;
};

const migrateV5ToV6: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const cameras = object(candidate.cameras);
  const records = cameras ? object(cameras.cameras) : null;
  if (cameras) cameras.version = PROJECT_CAMERAS_VERSION;
  if (records) for (const value of Object.values(records)) {
    const camera = object(value);
    if (camera && !Array.isArray(camera.keyframes)) camera.keyframes = [];
  }
  if (cameras) cameras.render = {
    width: 1920,
    height: 1080,
    format: 'png',
    quality: 0.92,
    fileName: 'painterly-sandbox',
    duration: 6,
    fps: 30,
  };
  candidate.formatVersion = 6;
  return candidate;
};

/**
 * The early editor shipped a fixed set of hidden sample props as scene
 * objects. They were runtime templates rather than portable model assets, so
 * v7 retires them while preserving the terrain, editor cube, imported models,
 * groups, and hierarchy below those samples.
 */
const migrateV6ToV7: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const scene = object(candidate.scene);
  const objects = scene ? object(scene.objects) : null;
  if (scene && objects) {
    const retiredIds = new Set<string>();
    for (const [id, value] of Object.entries(objects)) {
      const sceneObject = object(value);
      const objectSource = sceneObject ? object(sceneObject.source) : null;
      if (
        objectSource?.kind === 'builtin' &&
        (objectSource.builtin !== 'editor-cube' || id !== 'object:editor-cube')
      ) {
        retiredIds.add(id);
      }
    }

    const retainedParent = (parentId: unknown): string | null => {
      let current = typeof parentId === 'string' ? parentId : null;
      const visited = new Set<string>();
      while (current && retiredIds.has(current) && !visited.has(current)) {
        visited.add(current);
        const retiredParent = object(objects[current])?.parentId;
        current = typeof retiredParent === 'string' ? retiredParent : null;
      }
      return current && objects[current] ? current : null;
    };

    for (const [id, value] of Object.entries(objects)) {
      if (retiredIds.has(id)) continue;
      const sceneObject = object(value);
      if (sceneObject) sceneObject.parentId = retainedParent(sceneObject.parentId);
    }
    for (const id of retiredIds) delete objects[id];

    const retained = Object.values(objects)
      .map(object)
      .filter((value): value is Record<string, unknown> => value !== null);
    const siblingOrder = new Map<string, number>();
    for (const value of retained.sort((left, right) =>
      Number(left.order ?? 0) - Number(right.order ?? 0)
    )) {
      const parentKey = typeof value.parentId === 'string'
        ? value.parentId
        : '__root__';
      value.order = siblingOrder.get(parentKey) ?? 0;
      siblingOrder.set(parentKey, (siblingOrder.get(parentKey) ?? 0) + 1);
    }
    scene.rootObjectIds = retained
      .filter((value) => value.parentId === null)
      .sort((left, right) => Number(left.order) - Number(right.order))
      .map((value) => value.id);
  }
  candidate.formatVersion = 7;
  return candidate;
};

const LEGACY_MATERIAL_IDS: Readonly<Record<string, string>> = {
  'material:painterly-specular': 'material:ibr-glossy',
  'material:matte-pbr': 'material:ibr-diffuse',
};

const LEGACY_DEFAULT_MATERIAL_NAMES: Readonly<Record<string, string>> = {
  'Painterly specular': 'IBR Glossy',
  'Matte PBR': 'IBR Diffuse',
};

const migrateV7ToV8: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  const materials = object(candidate.materials);
  const assets = materials ? object(materials.assets) : null;
  if (materials) materials.version = PROJECT_MATERIALS_VERSION;
  if (assets) {
    const migratedAssets: Record<string, unknown> = {};
    for (const [sourceId, value] of Object.entries(assets)) {
      const targetId = LEGACY_MATERIAL_IDS[sourceId] ?? sourceId;
      const asset = object(value);
      if (!asset) {
        if (!(targetId in migratedAssets)) migratedAssets[targetId] = value;
        continue;
      }
      asset.id = targetId;
      asset.graph = migrateLegacyMaterialGraph(asset.graph);
      const migratedName = sourceId in LEGACY_MATERIAL_IDS && typeof asset.name === 'string'
        ? LEGACY_DEFAULT_MATERIAL_NAMES[asset.name]
        : undefined;
      if (migratedName) asset.name = migratedName;
      // If a user somehow already authored the new built-in id, keep that
      // explicit asset rather than overwriting it with the legacy alias.
      if (!(targetId in migratedAssets) || sourceId === targetId) {
        migratedAssets[targetId] = asset;
      }
    }
    materials!.assets = migratedAssets;
  }

  const scene = object(candidate.scene);
  const sceneObjects = scene ? object(scene.objects) : null;
  if (sceneObjects) {
    for (const value of Object.values(sceneObjects)) {
      const sceneObject = object(value);
      if (!sceneObject || !Array.isArray(sceneObject.materialSlots)) continue;
      for (const slotValue of sceneObject.materialSlots) {
        const slot = object(slotValue);
        if (slot && typeof slot.materialId === 'string') {
          slot.materialId = LEGACY_MATERIAL_IDS[slot.materialId] ?? slot.materialId;
        }
      }
    }
  }

  const scatter = object(candidate.scatter);
  const scatterAssets = scatter ? object(scatter.assets) : null;
  if (scatterAssets) {
    for (const value of Object.values(scatterAssets)) {
      const asset = object(value);
      if (asset) asset.graph = migrateMeadowGraphToV40(asset.graph);
    }
  }
  candidate.formatVersion = 8;
  return candidate;
};

const migrateV8ToV9: ProjectMigration = (source) => {
  const candidate = structuredClone(source);
  candidate.assetLibrary = {
    version: PROJECT_ASSET_LIBRARY_VERSION,
    folders: {},
    assetFolders: {},
  };
  candidate.formatVersion = 9;
  return candidate;
};

const PROJECT_MIGRATIONS = new Map<number, ProjectMigration>([
  [0, migrateV0ToV1],
  [1, migrateV1ToV2],
  [2, migrateV2ToV3],
  [3, migrateV3ToV4],
  [4, migrateV4ToV5],
  [5, migrateV5ToV6],
  [6, migrateV6ToV7],
  [7, migrateV7ToV8],
  [8, migrateV8ToV9],
]);

export function migrateProjectDocument(
  source: unknown,
): ProjectMigrationResult {
  const root = object(source);
  if (!root || !Number.isInteger(root.formatVersion)) {
    return {
      ok: false,
      code: 'invalid-root',
      message: 'Project data has no valid integer formatVersion.',
    };
  }
  const sourceVersion = root.formatVersion as number;
  if (sourceVersion > PROJECT_DOCUMENT_VERSION) {
    return {
      ok: false,
      code: 'unsupported-future-version',
      message: `Project format v${sourceVersion} is newer than supported v${PROJECT_DOCUMENT_VERSION}.`,
      sourceVersion,
    };
  }
  if (sourceVersion < 0) {
    return {
      ok: false,
      code: 'invalid-root',
      message: `Project format v${sourceVersion} is invalid.`,
      sourceVersion,
    };
  }

  let candidate: unknown;
  try {
    candidate = structuredClone(source);
    for (
      let version = sourceVersion;
      version < PROJECT_DOCUMENT_VERSION;
      version++
    ) {
      const migration = PROJECT_MIGRATIONS.get(version);
      if (!migration) {
        return {
          ok: false,
          code: 'missing-migration',
          message: `No project migration exists from v${version} to v${version + 1}.`,
          sourceVersion,
        };
      }
      const current = object(candidate);
      if (!current) throw new Error(`Migration v${version} produced a non-object.`);
      candidate = migration(current);
    }
  } catch (error) {
    return {
      ok: false,
      code: 'migration-failed',
      message: error instanceof Error ? error.message : String(error),
      sourceVersion,
    };
  }

  const validation = validateProjectDocument(candidate);
  if (!validation.ok) {
    return {
      ok: false,
      code: 'invalid-document',
      message: 'Project validation failed after migration.',
      issues: validation.issues,
      sourceVersion,
    };
  }
  return {
    ok: true,
    project: validation.project,
    migratedFrom:
      sourceVersion === PROJECT_DOCUMENT_VERSION ? null : sourceVersion,
  };
}
