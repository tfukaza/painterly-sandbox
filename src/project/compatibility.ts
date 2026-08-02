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
  createDefaultWorldEditorState,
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
import { compileMaterialGraph, createMaterialGraph } from '../materials/graph.js';

export const SHOWCASE_RUNTIME_IDS: Record<ShowcaseObjectId, SceneObjectId> = {
  'specular-sphere': BUILTIN_SCENE_OBJECT_IDS.specularSphere,
  'specular-cube': BUILTIN_SCENE_OBJECT_IDS.specularCube,
  'specular-cylinder-vertical':
    BUILTIN_SCENE_OBJECT_IDS.specularCylinderVertical,
  'specular-cylinder-horizontal':
    BUILTIN_SCENE_OBJECT_IDS.specularCylinderHorizontal,
  'specular-train': BUILTIN_SCENE_OBJECT_IDS.specularTrain,
};

export function showcaseObjectIdForRuntimeId(
  runtimeId: SceneObjectId,
): ShowcaseObjectId | null {
  return (
    (Object.entries(SHOWCASE_RUNTIME_IDS) as [ShowcaseObjectId, SceneObjectId][])
      .find(([, id]) => id === runtimeId)?.[0] ?? null
  );
}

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
): ProjectSceneObjectV1 | null {
  return scene.objects[id] ?? null;
}

export function selectWorldEditorState(
  project: ProjectDocument,
): WorldEditorState {
  const fallback = createDefaultWorldEditorState();
  const cube = sceneObject(project.scene, BUILTIN_SCENE_OBJECT_IDS.editorCube);
  const showcaseVisible = Object.values(SHOWCASE_RUNTIME_IDS).some(
    (id) => sceneObject(project.scene, id)?.visible ?? false,
  );
  const candidate: WorldEditorState = {
    version: WORLD_EDITOR_STATE_VERSION,
    cube: {
      visible: cube?.visible ?? false,
      position: cube
        ? [...cube.transform.position]
        : [...fallback.cube.position],
      size: cube
        ? [...cube.transform.scale]
        : [...fallback.cube.size],
      tool:
        project.scene.transformTool === 'scale'
          ? 'scale'
          : 'move',
    },
    rustedCarVisible: sceneObject(
      project.scene,
      BUILTIN_SCENE_OBJECT_IDS.rustingRelic,
    )?.visible ?? false,
    stopSignVisible: sceneObject(
      project.scene,
      BUILTIN_SCENE_OBJECT_IDS.rustyStopSign,
    )?.visible ?? false,
    interactionSphereVisible: sceneObject(
      project.scene,
      BUILTIN_SCENE_OBJECT_IDS.interactionSphere,
    )?.visible ?? false,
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
  if (cube) {
    cube.visible = normalized.cube.visible;
    cube.transform.position = [...normalized.cube.position];
    cube.transform.scale = [...normalized.cube.size];
  }
  scene.transformTool = normalized.cube.tool;
  const relic = sceneObject(scene, BUILTIN_SCENE_OBJECT_IDS.rustingRelic);
  if (relic) relic.visible = normalized.rustedCarVisible;
  const stopSign = sceneObject(scene, BUILTIN_SCENE_OBJECT_IDS.rustyStopSign);
  if (stopSign) stopSign.visible = normalized.stopSignVisible;
  const interaction = sceneObject(
    scene,
    BUILTIN_SCENE_OBJECT_IDS.interactionSphere,
  );
  if (interaction) interaction.visible = normalized.interactionSphereVisible;
  for (const id of Object.values(SHOWCASE_RUNTIME_IDS)) {
    const object = sceneObject(scene, id);
    if (object) object.visible = normalized.showcaseObjectsVisible;
  }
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
    project.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular];
  const matte = project.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr];
  const painterlyDefinition = painterly
    ? compileMaterialGraph(painterly.name, painterly.graph).definition
    : null;
  const matteDefinition = matte ? compileMaterialGraph(matte.name, matte.graph).definition : null;
  const assignments = structuredClone(fallback.assignments);
  const positions = structuredClone(fallback.positions);
  for (const [objectId, runtimeId] of Object.entries(
    SHOWCASE_RUNTIME_IDS,
  ) as [ShowcaseObjectId, SceneObjectId][]) {
    const object = sceneObject(project.scene, runtimeId);
    if (!object) continue;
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
        painterlyDefinition?.kind === 'painterly-reflection'
          ? structuredClone(painterlyDefinition)
          : fallback.materials['painterly-specular'],
      'matte-pbr':
        matteDefinition?.kind === 'pbr'
          ? structuredClone(matteDefinition)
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
  ]!.name = normalized.materials['painterly-specular'].name;
  slice.materials.assets[
    BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular
  ]!.graph = createMaterialGraph(normalized.materials['painterly-specular']);
  slice.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr]!.name =
    normalized.materials['matte-pbr'].name;
  slice.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr]!.graph =
    createMaterialGraph(normalized.materials['matte-pbr']);
  for (const [objectId, runtimeId] of Object.entries(
    SHOWCASE_RUNTIME_IDS,
  ) as [ShowcaseObjectId, SceneObjectId][]) {
    const object = sceneObject(slice.scene, runtimeId);
    if (!object) continue;
    object.transform.position = [...normalized.positions[objectId]];
    object.materialSlots = [
      {
        slot: 0,
        name: 'Surface',
        materialId:
          SHOWCASE_MATERIAL_RUNTIME_IDS[normalized.assignments[objectId]],
      },
    ];
  }
}
