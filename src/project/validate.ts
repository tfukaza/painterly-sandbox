import { validateEnvironmentConfig } from '../ui/environment/persist.js';
import { validateGraph } from '../ui/graph/persist.js';
import { isRuntimeId } from './ids.js';
import { validateStoredModelAsset } from './model-assets.js';
import { compileMaterialGraph, materialGraphOutput } from '../materials/graph.js';
import { isIbrSurfaceKind } from '../materials/ibr/types.js';
import { validateStoredTextureAsset } from './texture-assets.js';
import {
  BUILTIN_SCENE_OBJECT_KINDS,
  PLANAR_REFLECTION_RESOLUTION_SCALES,
  PROJECT_ASSET_LIBRARY_VERSION,
  PROJECT_CAMERAS_VERSION,
  PROJECT_DOCUMENT_VERSION,
  PROJECT_ENVIRONMENT_VERSION,
  PROJECT_MATERIALS_VERSION,
  PROJECT_MODELS_VERSION,
  PROJECT_SCATTER_VERSION,
  PROJECT_SCENE_VERSION,
  PROJECT_TERRAIN_VERSION,
  PROJECT_TEXTURES_VERSION,
  REFLECTION_PROBE_RESOLUTIONS,
  type ProjectDocument,
  type ProjectSceneObjectV1,
  type ProjectVector3,
} from './types.js';

export type ProjectValidationResult =
  | { ok: true; project: ProjectDocument }
  | { ok: false; issues: string[] };

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function vector3(value: unknown): value is ProjectVector3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(finiteNumber)
  );
}

function finiteJsonValue(value: unknown): boolean {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return true;
  }
  if (finiteNumber(value)) return true;
  if (Array.isArray(value)) return value.every(finiteJsonValue);
  const object = record(value);
  return object !== null && Object.values(object).every(finiteJsonValue);
}

function validateMaterialGraph(
  value: unknown,
  path: string,
  issues: string[],
): void {
  const graph = record(value);
  if (!graph) {
    issues.push(`${path} must be an object.`);
    return;
  }
  if (graph.version !== 1 || !Number.isInteger(graph.nextId) || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    issues.push(`${path} has an unsupported structure.`);
    return;
  }
  const ids = new Set<string>();
  for (const [index, value] of graph.nodes.entries()) {
    const node = record(value);
    const position = node ? record(node.position) : null;
    if (!node || typeof node.id !== 'string' || !node.id || ids.has(node.id) ||
      typeof node.kind !== 'string' || !position || !finiteNumber(position.x) || !finiteNumber(position.y) ||
      !finiteJsonValue(node)) {
      issues.push(`${path}.nodes.${index} is invalid.`);
      continue;
    }
    ids.add(node.id);
  }
  for (const [index, value] of graph.edges.entries()) {
    const edge = record(value);
    const from = edge ? record(edge.from) : null;
    const to = edge ? record(edge.to) : null;
    if (!edge || typeof edge.id !== 'string' || !from || !to ||
      !ids.has(String(from.nodeId)) || !ids.has(String(to.nodeId)) ||
      typeof from.port !== 'string' || typeof to.port !== 'string') {
      issues.push(`${path}.edges.${index} is invalid.`);
    }
  }
  try {
    const typed = value as ProjectDocument['materials']['assets'][string]['graph'];
    const output = materialGraphOutput(typed);
    if (!output) issues.push(`${path} must contain a surface output node.`);
    else if (!isIbrSurfaceKind(output.surface)) issues.push(`${path} has an invalid IBR surface kind.`);
    else compileMaterialGraph('Material', typed);
  } catch (error) {
    issues.push(`${path} cannot compile: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function validateSceneObject(
  value: unknown,
  key: string,
  materialIds: Set<string>,
  modelIds: Set<string>,
  issues: string[],
): ProjectSceneObjectV1 | null {
  const object = record(value);
  const path = `scene.objects.${key}`;
  if (!object) {
    issues.push(`${path} must be an object.`);
    return null;
  }
  if (!isRuntimeId(object.id, 'object')) {
    issues.push(`${path}.id is invalid.`);
    return null;
  }
  if (object.id !== key) issues.push(`${path}.id must match its record key.`);
  if (typeof object.name !== 'string' || !object.name.trim())
    issues.push(`${path}.name must be a non-empty string.`);
  if (
    object.parentId !== null &&
    !isRuntimeId(object.parentId, 'object')
  ) {
    issues.push(`${path}.parentId is invalid.`);
  }
  if (typeof object.visible !== 'boolean')
    issues.push(`${path}.visible must be boolean.`);
  if (!Number.isInteger(object.order) || (object.order as number) < 0)
    issues.push(`${path}.order must be a non-negative integer.`);
  const source = record(object.source);
  const sourceIsValid = source?.kind === 'group' ||
    source?.kind === 'terrain' ||
    (source?.kind === 'builtin' && BUILTIN_SCENE_OBJECT_KINDS.includes(
      source.builtin as (typeof BUILTIN_SCENE_OBJECT_KINDS)[number],
    )) ||
    (source?.kind === 'model' && isRuntimeId(source.assetId, 'model')) ||
    (source?.kind === 'reflection-probe' && (
      source.shape === 'sphere'
        ? finiteNumber(source.radius) && source.radius > 0 &&
          REFLECTION_PROBE_RESOLUTIONS.includes(
            source.resolution as (typeof REFLECTION_PROBE_RESOLUTIONS)[number],
          ) && finiteNumber(source.priority)
        : source.shape === 'planar' &&
          Array.isArray(source.size) && source.size.length === 2 &&
          source.size.every((value) => finiteNumber(value) && value > 0) &&
          PLANAR_REFLECTION_RESOLUTION_SCALES.includes(
            source.resolutionScale as (typeof PLANAR_REFLECTION_RESOLUTION_SCALES)[number],
          ) && finiteNumber(source.priority)
    ));
  if (!sourceIsValid) {
    issues.push(`${path}.source is invalid.`);
  } else if (source.kind === 'model' && !modelIds.has(source.assetId as string)) {
    issues.push(`${path} references missing model ${String(source.assetId)}.`);
  }
  if (
    object.reflectionSourceId !== null &&
    !isRuntimeId(object.reflectionSourceId, 'object')
  ) {
    issues.push(`${path}.reflectionSourceId is invalid.`);
  } else if (
    object.reflectionSourceId !== null &&
    source?.kind !== 'builtin' && source?.kind !== 'model'
  ) {
    issues.push(`${path}.reflectionSourceId is only supported on renderable objects.`);
  }
  const transform = record(object.transform);
  if (
    !transform ||
    !vector3(transform.position) ||
    !vector3(transform.rotation) ||
    !vector3(transform.scale)
  ) {
    issues.push(`${path}.transform must contain finite position, rotation, and scale vectors.`);
  }
  if (!Array.isArray(object.materialSlots)) {
    issues.push(`${path}.materialSlots must be an array.`);
  } else {
    const slots = new Set<number>();
    for (const [index, candidate] of object.materialSlots.entries()) {
      const slot = record(candidate);
      if (
        !slot ||
        !Number.isInteger(slot.slot) ||
        (slot.slot as number) < 0 ||
        typeof slot.name !== 'string' || !slot.name.trim() ||
        (slot.materialId !== null && !isRuntimeId(slot.materialId, 'material'))
      ) {
        issues.push(`${path}.materialSlots.${index} is invalid.`);
        continue;
      }
      if (slots.has(slot.slot as number))
        issues.push(`${path} has duplicate material slot ${String(slot.slot)}.`);
      slots.add(slot.slot as number);
      if (slot.materialId !== null && !materialIds.has(slot.materialId))
        issues.push(`${path} references missing material ${slot.materialId}.`);
    }
    if ((source?.kind === 'reflection-probe' || source?.kind === 'terrain') && object.materialSlots.length > 0)
      issues.push(`${path}.materialSlots must be empty for terrain and reflection probes.`);
  }
  return object as unknown as ProjectSceneObjectV1;
}

function validateVersions(document: Record<string, unknown>, issues: string[]): void {
  const versions = [
    ['scene', PROJECT_SCENE_VERSION],
    ['terrain', PROJECT_TERRAIN_VERSION],
    ['models', PROJECT_MODELS_VERSION],
    ['materials', PROJECT_MATERIALS_VERSION],
    ['textures', PROJECT_TEXTURES_VERSION],
    ['scatter', PROJECT_SCATTER_VERSION],
    ['environment', PROJECT_ENVIRONMENT_VERSION],
    ['cameras', PROJECT_CAMERAS_VERSION],
    ['assetLibrary', PROJECT_ASSET_LIBRARY_VERSION],
  ] as const;
  for (const [key, version] of versions) {
    const section = record(document[key]);
    if (!section) issues.push(`${key} must be an object.`);
    else if (section.version !== version)
      issues.push(`${key}.version must be ${version}.`);
  }
}

export function validateProjectDocument(
  candidate: unknown,
): ProjectValidationResult {
  const issues: string[] = [];
  const document = record(candidate);
  if (!document) return { ok: false, issues: ['Project document must be an object.'] };
  if (document.formatVersion !== PROJECT_DOCUMENT_VERSION)
    issues.push(`formatVersion must be ${PROJECT_DOCUMENT_VERSION}.`);
  if (!isRuntimeId(document.id, 'project')) issues.push('id is invalid.');
  if (typeof document.name !== 'string' || !document.name.trim())
    issues.push('name must be a non-empty string.');
  validateVersions(document, issues);

  const materials = record(document.materials);
  const materialAssets = materials ? record(materials.assets) : null;
  const materialIds = new Set<string>();
  if (!materialAssets) {
    issues.push('materials.assets must be an object.');
  } else {
    for (const [key, value] of Object.entries(materialAssets)) {
      const asset = record(value);
      const path = `materials.assets.${key}`;
      if (!asset || !isRuntimeId(asset.id, 'material')) {
        issues.push(`${path}.id is invalid.`);
        continue;
      }
      if (asset.id !== key) issues.push(`${path}.id must match its record key.`);
      materialIds.add(asset.id);
      if (typeof asset.name !== 'string' || !asset.name.trim())
        issues.push(`${path}.name must be a non-empty string.`);
      validateMaterialGraph(asset.graph, `${path}.graph`, issues);
    }
  }

  const models = record(document.models);
  const modelAssets = models ? record(models.assets) : null;
  const modelIds = new Set<string>();
  if (!modelAssets) {
    issues.push('models.assets must be an object.');
  } else {
    for (const [key, value] of Object.entries(modelAssets)) {
      const asset = record(value);
      const path = `models.assets.${key}`;
      if (!asset || !isRuntimeId(asset.id, 'model')) {
        issues.push(`${path}.id is invalid.`);
        continue;
      }
      if (asset.id !== key) issues.push(`${path}.id must match its record key.`);
      modelIds.add(asset.id);
      if (typeof asset.name !== 'string' || !asset.name.trim())
        issues.push(`${path}.name must be a non-empty string.`);
      if (typeof asset.fileName !== 'string' || !/\.glb$/i.test(asset.fileName.trim()))
        issues.push(`${path}.fileName must end in .glb.`);
      if (asset.format !== 'glb') issues.push(`${path}.format must be glb.`);
      if (!Number.isInteger(asset.byteLength) || (asset.byteLength as number) < 12)
        issues.push(`${path}.byteLength must be an integer of at least 12.`);
      if (typeof asset.contentBase64 !== 'string') {
        issues.push(`${path}.contentBase64 must be a string.`);
      } else if (
        Number.isInteger(asset.byteLength) &&
        (asset.byteLength as number) >= 12
      ) {
        try {
          validateStoredModelAsset(
            asset as unknown as ProjectDocument['models']['assets'][string],
          );
        } catch (error) {
          issues.push(
            `${path}.contentBase64 is invalid: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      if (!Array.isArray(asset.materialSlots) || asset.materialSlots.some((value) => {
        const slot = record(value);
        return !slot || !Number.isInteger(slot.slot) || (slot.slot as number) < 0 ||
          typeof slot.name !== 'string' || !slot.name.trim();
      })) issues.push(`${path}.materialSlots is invalid.`);
    }
  }

  const textures = record(document.textures);
  const textureAssets = textures ? record(textures.assets) : null;
  const textureIds = new Set<string>();
  if (!textureAssets) issues.push('textures.assets must be an object.');
  else for (const [key, value] of Object.entries(textureAssets)) {
    const asset = record(value);
    const path = `textures.assets.${key}`;
    if (!asset || !isRuntimeId(asset.id, 'texture')) {
      issues.push(`${path}.id is invalid.`);
      continue;
    }
    textureIds.add(asset.id);
    if (asset.id !== key) issues.push(`${path}.id must match its record key.`);
    if (typeof asset.name !== 'string' || !asset.name.trim()) issues.push(`${path}.name must be a non-empty string.`);
    try { validateStoredTextureAsset(asset as unknown as ProjectDocument['textures']['assets'][string]); }
    catch (error) { issues.push(`${path} is invalid: ${error instanceof Error ? error.message : String(error)}`); }
  }
  if (materialAssets) {
    for (const [key, value] of Object.entries(materialAssets)) {
      const asset = record(value);
      const graph = asset ? record(asset.graph) : null;
      if (!graph || !Array.isArray(graph.nodes)) continue;
      for (const [index, value] of graph.nodes.entries()) {
        const node = record(value);
        if (
          node?.kind === 'texture-sample' &&
          node.textureId !== null &&
          !textureIds.has(String(node.textureId))
        ) {
          issues.push(
            `materials.assets.${key}.graph.nodes.${index} references a missing texture.`,
          );
        }
      }
    }
  }

  const scene = record(document.scene);
  const sceneObjects = scene ? record(scene.objects) : null;
  const objects = new Map<string, ProjectSceneObjectV1>();
  if (!sceneObjects) {
    issues.push('scene.objects must be an object.');
  } else {
    for (const [key, value] of Object.entries(sceneObjects)) {
      const object = validateSceneObject(value, key, materialIds, modelIds, issues);
      if (object) objects.set(key, object);
    }
  }
  const roots = scene?.rootObjectIds;
  if (!Array.isArray(roots) || !roots.every((id) => isRuntimeId(id, 'object'))) {
    issues.push('scene.rootObjectIds must contain object ids.');
  } else {
    const rootSet = new Set(roots);
    if (rootSet.size !== roots.length)
      issues.push('scene.rootObjectIds must not contain duplicates.');
    for (const rootId of rootSet) {
      const object = objects.get(rootId);
      if (!object) issues.push(`scene root ${rootId} does not exist.`);
      else if (object.parentId !== null)
        issues.push(`scene root ${rootId} must not have a parent.`);
    }
    for (const object of objects.values()) {
      if (object.parentId === null && !rootSet.has(object.id))
        issues.push(`root object ${object.id} is missing from rootObjectIds.`);
      if (object.parentId !== null && !objects.has(object.parentId))
        issues.push(`object ${object.id} references missing parent ${object.parentId}.`);
      if (isRuntimeId(object.reflectionSourceId, 'object')) {
        const reflectionSource = objects.get(object.reflectionSourceId);
        if (!reflectionSource) {
          issues.push(
            `object ${object.id} references missing reflection probe ${object.reflectionSourceId}.`,
          );
        } else if (reflectionSource.source.kind !== 'reflection-probe') {
          issues.push(
            `object ${object.id} reflectionSourceId must reference a reflection probe.`,
          );
        }
      }
      const ancestors = new Set<string>([object.id]);
      let parentId = object.parentId;
      while (parentId !== null) {
        if (ancestors.has(parentId)) {
          issues.push(`scene hierarchy contains a cycle through ${object.id}.`);
          break;
        }
        ancestors.add(parentId);
        parentId = objects.get(parentId)?.parentId ?? null;
      }
    }
  }
  if (
    scene &&
    scene.transformTool !== 'move' &&
    scene.transformTool !== 'rotate' &&
    scene.transformTool !== 'scale'
  )
    issues.push('scene.transformTool is invalid.');

  const terrain = record(document.terrain);
  if (terrain) {
    if (terrain.kind !== 'heightfield') issues.push('terrain.kind is unsupported.');
    if (
      !Array.isArray(terrain.size) ||
      terrain.size.length !== 2 ||
      !terrain.size.every((value) => finiteNumber(value) && value > 0)
    ) {
      issues.push('terrain.size must contain two positive finite values.');
    }
    const resolution = typeof terrain.resolution === 'number' ? terrain.resolution : 0;
    const sampleCount = resolution ** 2;
    if (!Number.isInteger(resolution) || resolution < 3 || ((resolution - 1) & (resolution - 2)) !== 0)
      issues.push('terrain.resolution must equal 2^n + 1.');
    if (!Number.isInteger(terrain.chunkSize) || (terrain.chunkSize as number) < 1 || (resolution - 1) % (terrain.chunkSize as number) !== 0)
      issues.push('terrain.chunkSize must evenly divide the terrain cells.');
    const base64Bytes = (value: unknown): number => {
      if (typeof value !== 'string') return -1;
      try { return Uint8Array.from(atob(value), (character) => character.charCodeAt(0)).byteLength; }
      catch { return -1; }
    };
    if (base64Bytes(terrain.heightsBase64) !== sampleCount * 4)
      issues.push('terrain.heightsBase64 has an invalid sample count.');
    if (base64Bytes(terrain.holeMaskBase64) !== sampleCount)
      issues.push('terrain.holeMaskBase64 has an invalid sample count.');
    if (!Array.isArray(terrain.surfaceLayers) || terrain.surfaceLayers.length === 0)
      issues.push('terrain.surfaceLayers must contain at least one layer.');
    else for (const [index, value] of terrain.surfaceLayers.entries()) {
      const layer = record(value);
      const path = `terrain.surfaceLayers.${index}`;
      if (!layer || !isRuntimeId(layer.id, 'terrain-layer')) issues.push(`${path}.id is invalid.`);
      if (!layer || typeof layer.name !== 'string' || !layer.name.trim()) issues.push(`${path}.name is invalid.`);
      if (!layer || typeof layer.color !== 'string') issues.push(`${path}.color is invalid.`);
      if (!layer || (layer.textureId !== null && !isRuntimeId(layer.textureId, 'texture'))) issues.push(`${path}.textureId is invalid.`);
      if (layer?.textureId !== null && !textureIds.has(String(layer?.textureId))) issues.push(`${path}.textureId references a missing texture.`);
      if (!layer || !finiteNumber(layer.tileSize) || (layer.tileSize as number) <= 0) issues.push(`${path}.tileSize is invalid.`);
      if (!layer || (layer.purpose !== 'surface' && layer.purpose !== 'grass' && layer.purpose !== 'shrubs')) issues.push(`${path}.purpose is invalid.`);
      const splats = record(terrain.splatMaps);
      if (!layer || base64Bytes(splats?.[layer.id as string]) !== sampleCount) issues.push(`${path} has an invalid splat map.`);
    }
    if (!Array.isArray(terrain.waterBodies)) issues.push('terrain.waterBodies must be an array.');
    else for (const [index, value] of terrain.waterBodies.entries()) {
      const water = record(value);
      const path = `terrain.waterBodies.${index}`;
      if (!water || !isRuntimeId(water.id, 'water')) issues.push(`${path}.id is invalid.`);
      if (!water || typeof water.name !== 'string' || !water.name.trim()) issues.push(`${path}.name is invalid.`);
      if (!water || !finiteNumber(water.height) || !finiteNumber(water.opacity)) issues.push(`${path} numeric values are invalid.`);
      if (!water || typeof water.color !== 'string') issues.push(`${path}.color is invalid.`);
      if (!water || !Array.isArray(water.position) || water.position.length !== 2 || !water.position.every(finiteNumber)) issues.push(`${path}.position is invalid.`);
      if (!water || !Array.isArray(water.size) || water.size.length !== 2 || !water.size.every((number) => finiteNumber(number) && number > 0)) issues.push(`${path}.size is invalid.`);
    }
    const lod = record(terrain.lod);
    if (!lod || !Number.isInteger(lod.levels) || (lod.levels as number) < 1 || !finiteNumber(lod.distanceScale) || (lod.distanceScale as number) <= 0)
      issues.push('terrain.lod is invalid.');
  }

  const scatter = record(document.scatter);
  const scatterAssets = scatter ? record(scatter.assets) : null;
  const scatterIds = new Set<string>();
  if (!scatterAssets) {
    issues.push('scatter.assets must be an object.');
  } else {
    for (const [key, value] of Object.entries(scatterAssets)) {
      const asset = record(value);
      const path = `scatter.assets.${key}`;
      if (!asset || !isRuntimeId(asset.id, 'scatter')) {
        issues.push(`${path}.id is invalid.`);
        continue;
      }
      if (asset.id !== key) issues.push(`${path}.id must match its record key.`);
      scatterIds.add(asset.id);
      if (typeof asset.name !== 'string' || !asset.name.trim())
        issues.push(`${path}.name must be a non-empty string.`);
      if (!validateGraph(asset.graph)) issues.push(`${path}.graph is invalid.`);
    }
    if (
      !isRuntimeId(scatter?.activeAssetId, 'scatter') ||
      !(scatter.activeAssetId in scatterAssets)
    ) {
      issues.push('scatter.activeAssetId must reference an existing asset.');
    }
  }

  const assetLibrary = record(document.assetLibrary);
  const folders = assetLibrary ? record(assetLibrary.folders) : null;
  const assetFolders = assetLibrary ? record(assetLibrary.assetFolders) : null;
  const folderIds = new Set<string>();
  if (!folders) issues.push('assetLibrary.folders must be an object.');
  else {
    for (const [key, value] of Object.entries(folders)) {
      const folder = record(value);
      const path = `assetLibrary.folders.${key}`;
      if (!folder || !isRuntimeId(folder.id, 'asset-folder')) {
        issues.push(`${path}.id is invalid.`);
        continue;
      }
      folderIds.add(folder.id);
      if (folder.id !== key) issues.push(`${path}.id must match its record key.`);
      if (typeof folder.name !== 'string' || !folder.name.trim())
        issues.push(`${path}.name must be a non-empty string.`);
      if (folder.parentId !== null && !isRuntimeId(folder.parentId, 'asset-folder'))
        issues.push(`${path}.parentId is invalid.`);
      if (!Number.isInteger(folder.order) || (folder.order as number) < 0)
        issues.push(`${path}.order must be a non-negative integer.`);
    }
    for (const [key, value] of Object.entries(folders)) {
      const folder = record(value);
      if (!folder || !isRuntimeId(folder.id, 'asset-folder')) continue;
      if (folder.parentId !== null && !folderIds.has(String(folder.parentId)))
        issues.push(`assetLibrary.folders.${key}.parentId references a missing folder.`);
      const ancestors = new Set<string>([folder.id]);
      let parentId = typeof folder.parentId === 'string' ? folder.parentId : null;
      while (parentId) {
        if (ancestors.has(parentId)) {
          issues.push(`assetLibrary.folders.${key} creates a folder cycle.`);
          break;
        }
        ancestors.add(parentId);
        const parent = record(folders[parentId]);
        parentId = typeof parent?.parentId === 'string' ? parent.parentId : null;
      }
    }
  }
  if (!assetFolders) issues.push('assetLibrary.assetFolders must be an object.');
  else {
    const projectAssetIds = new Set([
      ...modelIds,
      ...materialIds,
      ...textureIds,
      ...scatterIds,
    ]);
    for (const [assetId, folderId] of Object.entries(assetFolders)) {
      if (!projectAssetIds.has(assetId))
        issues.push(`assetLibrary.assetFolders.${assetId} references a missing asset.`);
      if (!isRuntimeId(folderId, 'asset-folder') || !folderIds.has(folderId))
        issues.push(`assetLibrary.assetFolders.${assetId} references a missing folder.`);
    }
  }

  const environment = record(document.environment);
  if (environment && !validateEnvironmentConfig(environment.config))
    issues.push('environment.config is invalid.');

  const cameras = record(document.cameras);
  const cameraRecords = cameras ? record(cameras.cameras) : null;
  if (!cameraRecords) {
    issues.push('cameras.cameras must be an object.');
  } else {
    for (const [key, value] of Object.entries(cameraRecords)) {
      const camera = record(value);
      const path = `cameras.cameras.${key}`;
      if (!camera || !isRuntimeId(camera.id, 'camera')) {
        issues.push(`${path}.id is invalid.`);
        continue;
      }
      if (camera.id !== key) issues.push(`${path}.id must match its record key.`);
      if (typeof camera.name !== 'string' || !camera.name.trim())
        issues.push(`${path}.name must be a non-empty string.`);
      for (const property of ['alpha', 'beta', 'radius']) {
        if (!finiteNumber(camera[property]))
          issues.push(`${path}.${property} must be finite.`);
      }
      if (finiteNumber(camera.radius) && camera.radius <= 0)
        issues.push(`${path}.radius must be positive.`);
      if (!vector3(camera.target)) issues.push(`${path}.target is invalid.`);
      if (!Array.isArray(camera.keyframes)) issues.push(`${path}.keyframes must be an array.`);
      else for (const [index, value] of camera.keyframes.entries()) {
        const keyframe = record(value);
        const framePath = `${path}.keyframes.${index}`;
        if (!keyframe || typeof keyframe.id !== 'string' || !keyframe.id) issues.push(`${framePath}.id is invalid.`);
        if (!keyframe || !finiteNumber(keyframe.time) || (keyframe.time as number) < 0) issues.push(`${framePath}.time is invalid.`);
        for (const property of ['alpha', 'beta', 'radius']) if (!keyframe || !finiteNumber(keyframe[property])) issues.push(`${framePath}.${property} is invalid.`);
        if (!keyframe || !vector3(keyframe.target)) issues.push(`${framePath}.target is invalid.`);
      }
    }
    if (
      !isRuntimeId(cameras?.activeCameraId, 'camera') ||
      !(cameras.activeCameraId in cameraRecords)
    ) {
      issues.push('cameras.activeCameraId must reference an existing camera.');
    }
    const render = record(cameras?.render);
    if (!render) issues.push('cameras.render must be an object.');
    else {
      if (!Number.isInteger(render.width) || (render.width as number) < 64 || (render.width as number) > 8192) issues.push('cameras.render.width is invalid.');
      if (!Number.isInteger(render.height) || (render.height as number) < 64 || (render.height as number) > 8192) issues.push('cameras.render.height is invalid.');
      if (render.format !== 'png' && render.format !== 'jpeg') issues.push('cameras.render.format is invalid.');
      if (!finiteNumber(render.quality) || (render.quality as number) <= 0 || (render.quality as number) > 1) issues.push('cameras.render.quality is invalid.');
      if (typeof render.fileName !== 'string' || !render.fileName.trim()) issues.push('cameras.render.fileName is invalid.');
      if (!finiteNumber(render.duration) || (render.duration as number) <= 0 || (render.duration as number) > 300) issues.push('cameras.render.duration is invalid.');
      if (!Number.isInteger(render.fps) || (render.fps as number) < 1 || (render.fps as number) > 120) issues.push('cameras.render.fps is invalid.');
    }
  }

  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    project: structuredClone(candidate as ProjectDocument),
  };
}
