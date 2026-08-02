import {
  SHOWCASE_MATERIAL_STATE_VERSION,
  createDefaultShowcaseMaterialState,
  normalizeShowcaseMaterialState,
  type ShowcaseMaterialId,
  type ShowcaseMaterialState,
  type ShowcaseObjectId,
} from '../generator/showcase-material.js';
import {
  WORLD_EDITOR_STATE_VERSION,
  normalizeWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';
import {
  BUILTIN_MATERIAL_ASSET_IDS,
  BUILTIN_SCENE_OBJECT_IDS,
  type MaterialAssetId,
  type SceneObjectId,
} from './ids.js';
import type {
  ProjectDocument,
  ProjectMaterialsV1,
  ProjectSceneObjectV1,
  ProjectSceneV1,
} from './types.js';

const SHOWCASE_RUNTIME_IDS: Record<ShowcaseObjectId, SceneObjectId> = {
  'specular-sphere': BUILTIN_SCENE_OBJECT_IDS.specularSphere,
  'specular-cube': BUILTIN_SCENE_OBJECT_IDS.specularCube,
  'specular-cylinder-vertical':
    BUILTIN_SCENE_OBJECT_IDS.specularCylinderVertical,
  'specular-cylinder-horizontal':
    BUILTIN_SCENE_OBJECT_IDS.specularCylinderHorizontal,
  'specular-train': BUILTIN_SCENE_OBJECT_IDS.specularTrain,
};

const SHOWCASE_MATERIAL_RUNTIME_IDS: Record<
  ShowcaseMaterialId,
  MaterialAssetId
> = {
  'painterly-specular': BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular,
  'matte-pbr': BUILTIN_MATERIAL_ASSET_IDS.mattePbr,
};

function sceneObject(
  scene: ProjectSceneV1,
  id: SceneObjectId,
): ProjectSceneObjectV1 {
  const object = scene.objects[id];
  if (!object) throw new Error(`Project scene object ${id} is missing.`);
  return object;
}

export function selectWorldEditorState(
  project: ProjectDocument,
): WorldEditorState {
  const cube = sceneObject(project.scene, BUILTIN_SCENE_OBJECT_IDS.editorCube);
  const showcaseVisible = Object.values(SHOWCASE_RUNTIME_IDS).every(
    (id) => sceneObject(project.scene, id).visible,
  );
  const candidate: WorldEditorState = {
    version: WORLD_EDITOR_STATE_VERSION,
    cube: {
      visible: cube.visible,
      position: [...cube.transform.position],
      size: [...cube.transform.scale],
      tool: project.scene.transformTool,
    },
    rustedCarVisible: sceneObject(
      project.scene,
      BUILTIN_SCENE_OBJECT_IDS.rustingRelic,
    ).visible,
    stopSignVisible: sceneObject(
      project.scene,
      BUILTIN_SCENE_OBJECT_IDS.rustyStopSign,
    ).visible,
    interactionSphereVisible: sceneObject(
      project.scene,
      BUILTIN_SCENE_OBJECT_IDS.interactionSphere,
    ).visible,
    showcaseObjectsVisible: showcaseVisible,
  };
  const normalized = normalizeWorldEditorState(candidate);
  if (!normalized) throw new Error('Project world-editor compatibility state is invalid.');
  return normalized;
}

export function applyWorldEditorStateToScene(
  scene: ProjectSceneV1,
  state: WorldEditorState,
): void {
  const normalized = normalizeWorldEditorState(state);
  if (!normalized) throw new Error('Cannot apply invalid world-editor state.');
  const cube = sceneObject(scene, BUILTIN_SCENE_OBJECT_IDS.editorCube);
  cube.visible = normalized.cube.visible;
  cube.transform.position = [...normalized.cube.position];
  cube.transform.scale = [...normalized.cube.size];
  scene.transformTool = normalized.cube.tool;
  sceneObject(scene, BUILTIN_SCENE_OBJECT_IDS.rustingRelic).visible =
    normalized.rustedCarVisible;
  sceneObject(scene, BUILTIN_SCENE_OBJECT_IDS.rustyStopSign).visible =
    normalized.stopSignVisible;
  sceneObject(scene, BUILTIN_SCENE_OBJECT_IDS.interactionSphere).visible =
    normalized.interactionSphereVisible;
  for (const id of Object.values(SHOWCASE_RUNTIME_IDS))
    sceneObject(scene, id).visible = normalized.showcaseObjectsVisible;
}

function legacyMaterialId(materialId: MaterialAssetId): ShowcaseMaterialId {
  return materialId === BUILTIN_MATERIAL_ASSET_IDS.mattePbr
    ? 'matte-pbr'
    : 'painterly-specular';
}

export function selectShowcaseMaterialState(
  project: ProjectDocument,
): ShowcaseMaterialState {
  const fallback = createDefaultShowcaseMaterialState();
  const painterly =
    project.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular]
      ?.definition;
  const matte =
    project.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr]?.definition;
  const assignments = structuredClone(fallback.assignments);
  const positions = structuredClone(fallback.positions);
  for (const [objectId, runtimeId] of Object.entries(
    SHOWCASE_RUNTIME_IDS,
  ) as [ShowcaseObjectId, SceneObjectId][]) {
    const object = sceneObject(project.scene, runtimeId);
    assignments[objectId] = legacyMaterialId(
      object.materialSlots[0]?.materialId ??
        BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular,
    );
    positions[objectId] = [...object.transform.position];
  }
  return normalizeShowcaseMaterialState({
    version: SHOWCASE_MATERIAL_STATE_VERSION,
    assignments,
    positions,
    materials: {
      'painterly-specular':
        painterly?.kind === 'painterly-reflection'
          ? structuredClone(painterly)
          : fallback.materials['painterly-specular'],
      'matte-pbr':
        matte?.kind === 'pbr'
          ? structuredClone(matte)
          : fallback.materials['matte-pbr'],
    },
  });
}

export interface ShowcaseCompatibilitySlice {
  scene: ProjectSceneV1;
  materials: ProjectMaterialsV1;
}

export function selectShowcaseCompatibilitySlice(
  project: ProjectDocument,
): ShowcaseCompatibilitySlice {
  return { scene: project.scene, materials: project.materials };
}

export function replaceShowcaseCompatibilitySlice(
  project: ProjectDocument,
  slice: ShowcaseCompatibilitySlice,
): void {
  project.scene = slice.scene;
  project.materials = slice.materials;
}

export function applyShowcaseMaterialStateToSlice(
  slice: ShowcaseCompatibilitySlice,
  state: ShowcaseMaterialState,
): void {
  const normalized = normalizeShowcaseMaterialState(state);
  slice.materials.assets[
    BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular
  ]!.definition = structuredClone(
    normalized.materials['painterly-specular'],
  );
  slice.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr]!.definition =
    structuredClone(normalized.materials['matte-pbr']);
  for (const [objectId, runtimeId] of Object.entries(
    SHOWCASE_RUNTIME_IDS,
  ) as [ShowcaseObjectId, SceneObjectId][]) {
    const object = sceneObject(slice.scene, runtimeId);
    object.transform.position = [...normalized.positions[objectId]];
    object.materialSlots = [
      {
        slot: 0,
        materialId:
          SHOWCASE_MATERIAL_RUNTIME_IDS[normalized.assignments[objectId]],
      },
    ];
  }
}
