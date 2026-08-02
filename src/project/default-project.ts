import { TERRAIN_WORLD_SIZE } from '../generator/terrain-normal.js';
import {
  SHOWCASE_OBJECT_IDS,
  createDefaultShowcaseMaterialState,
  type ShowcaseMaterialId,
  type ShowcaseMaterialState,
  type ShowcaseObjectId,
} from '../generator/showcase-material.js';
import {
  createDefaultWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';
import { createDefaultEnvironment } from '../ui/environment/presets.js';
import type { MeadowEnvironmentConfig } from '../ui/environment/types.js';
import { createDefaultGraph } from '../ui/graph/default-graph.js';
import type { MeadowGraphDoc } from '../ui/graph/types.js';
import { createMaterialGraph } from '../materials/graph.js';
import { createDefaultTerrain } from '../terrain/heightfield.js';
import {
  BUILTIN_MATERIAL_ASSET_IDS,
  BUILTIN_SCENE_OBJECT_IDS,
  DEFAULT_CAMERA_ID,
  DEFAULT_SCATTER_ASSET_ID,
  createProjectId,
  type MaterialAssetId,
  type ProjectId,
  type SceneObjectId,
} from './ids.js';
import {
  PROJECT_CAMERAS_VERSION,
  PROJECT_DOCUMENT_VERSION,
  PROJECT_ENVIRONMENT_VERSION,
  PROJECT_MATERIALS_VERSION,
  PROJECT_MODELS_VERSION,
  PROJECT_SCATTER_VERSION,
  PROJECT_SCENE_VERSION,
  type BuiltinSceneObjectKind,
  type ProjectDocument,
  type ProjectMaterialSlotV1,
  type ProjectSceneObjectV1,
  type ProjectTransformV1,
} from './types.js';

export interface CurrentProjectState {
  graph: MeadowGraphDoc;
  environment: MeadowEnvironmentConfig;
  worldEditor: WorldEditorState;
  showcaseMaterials: ShowcaseMaterialState;
}

export interface CreateProjectOptions {
  id?: ProjectId;
  name?: string;
}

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

const SHOWCASE_ROTATIONS: Record<
  ShowcaseObjectId,
  ProjectTransformV1['rotation']
> = {
  'specular-sphere': [0, 0, 0],
  'specular-cube': [0, Math.PI / 6, 0],
  'specular-cylinder-vertical': [0, 0, 0],
  'specular-cylinder-horizontal': [0, 0, Math.PI / 2],
  'specular-train': [0, 0, 0],
};

function sceneObject(
  id: SceneObjectId,
  name: string,
  builtin: BuiltinSceneObjectKind,
  visible: boolean,
  transform: ProjectTransformV1,
  materialSlots: ProjectMaterialSlotV1[] = [],
): ProjectSceneObjectV1 {
  return {
    id,
    name,
    parentId: null,
    order: 0,
    visible,
    source: { kind: 'builtin', builtin },
    transform,
    materialSlots,
  };
}

function createScene(
  worldEditor: WorldEditorState,
  showcaseMaterials: ShowcaseMaterialState,
  environment: MeadowEnvironmentConfig,
): ProjectDocument['scene'] {
  const interactionRadius = environment.interaction.sphereRadius;
  const objects: Record<string, ProjectSceneObjectV1> = {};
  const add = (object: ProjectSceneObjectV1): void => {
    object.order = Object.keys(objects).length;
    objects[object.id] = object;
  };

  add(
    sceneObject(
      BUILTIN_SCENE_OBJECT_IDS.editorCube,
      'Cube',
      'editor-cube',
      worldEditor.cube.visible,
      {
        position: [...worldEditor.cube.position],
        rotation: [0, 0, 0],
        scale: [...worldEditor.cube.size],
      },
    ),
  );
  add(
    sceneObject(
      BUILTIN_SCENE_OBJECT_IDS.rustingRelic,
      'Rusting relic',
      'rusting-relic',
      worldEditor.rustedCarVisible,
      { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ),
  );
  add(
    sceneObject(
      BUILTIN_SCENE_OBJECT_IDS.rustyStopSign,
      'Rusty stop sign',
      'rusty-stop-sign',
      worldEditor.stopSignVisible,
      { position: [-34, 0, -18], rotation: [0, 0, 0], scale: [1, 1, 1] },
    ),
  );
  add(
    sceneObject(
      BUILTIN_SCENE_OBJECT_IDS.interactionSphere,
      'Interaction sphere',
      'interaction-sphere',
      worldEditor.interactionSphereVisible,
      {
        position: [46, interactionRadius, -46],
        rotation: [0, 0, 0],
        scale: [interactionRadius, interactionRadius, interactionRadius],
      },
    ),
  );

  for (const objectId of SHOWCASE_OBJECT_IDS) {
    const runtimeId = SHOWCASE_RUNTIME_IDS[objectId];
    const materialId = SHOWCASE_MATERIAL_RUNTIME_IDS[
      showcaseMaterials.assignments[objectId]
    ];
    add(
      sceneObject(
        runtimeId,
        showcaseObjectName(objectId),
        objectId,
        worldEditor.showcaseObjectsVisible,
        {
          position: [...showcaseMaterials.positions[objectId]],
          rotation: [...SHOWCASE_ROTATIONS[objectId]],
          scale: [1, 1, 1],
        },
        [{ slot: 0, name: 'Surface', materialId }],
      ),
    );
  }

  return {
    version: PROJECT_SCENE_VERSION,
    rootObjectIds: Object.values(objects).map((object) => object.id),
    objects,
    transformTool: worldEditor.cube.tool,
  };
}

function showcaseObjectName(objectId: ShowcaseObjectId): string {
  switch (objectId) {
    case 'specular-sphere':
      return 'Specular sphere';
    case 'specular-cube':
      return 'Specular cube';
    case 'specular-cylinder-vertical':
      return 'Vertical specular cylinder';
    case 'specular-cylinder-horizontal':
      return 'Horizontal specular cylinder';
    case 'specular-train':
      return 'Specular train';
  }
}

export function createProjectFromCurrentState(
  state: CurrentProjectState,
  options: CreateProjectOptions = {},
): ProjectDocument {
  const projectId = options.id ?? createProjectId();
  const painterlyId = BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular;
  const matteId = BUILTIN_MATERIAL_ASSET_IDS.mattePbr;
  const scatterId = DEFAULT_SCATTER_ASSET_ID;
  const cameraId = DEFAULT_CAMERA_ID;

  return {
    formatVersion: PROJECT_DOCUMENT_VERSION,
    id: projectId,
    name: options.name?.trim() || 'Illustration Meadow',
    scene: createScene(
      state.worldEditor,
      state.showcaseMaterials,
      state.environment,
    ),
    terrain: createDefaultTerrain([TERRAIN_WORLD_SIZE, TERRAIN_WORLD_SIZE]),
    models: {
      version: PROJECT_MODELS_VERSION,
      assets: {},
    },
    materials: {
      version: PROJECT_MATERIALS_VERSION,
      assets: {
        [painterlyId]: {
          id: painterlyId,
          name: state.showcaseMaterials.materials['painterly-specular'].name,
          graph: createMaterialGraph(
            state.showcaseMaterials.materials['painterly-specular'],
          ),
        },
        [matteId]: {
          id: matteId,
          name: state.showcaseMaterials.materials['matte-pbr'].name,
          graph: createMaterialGraph(
            state.showcaseMaterials.materials['matte-pbr'],
          ),
        },
      },
    },
    textures: {
      version: 1,
      assets: {},
    },
    scatter: {
      version: PROJECT_SCATTER_VERSION,
      activeAssetId: scatterId,
      assets: {
        [scatterId]: {
          id: scatterId,
          name: 'Illustration Meadow',
          graph: structuredClone(state.graph),
        },
      },
    },
    environment: {
      version: PROJECT_ENVIRONMENT_VERSION,
      config: structuredClone(state.environment),
    },
    cameras: {
      version: PROJECT_CAMERAS_VERSION,
      activeCameraId: cameraId,
      cameras: {
        [cameraId]: {
          id: cameraId,
          name: 'Viewport',
          alpha: -Math.PI / 2,
          beta: 0.72,
          radius: 210,
          target: [0, 0, 0],
          keyframes: [],
        },
      },
      render: {
        width: 1920,
        height: 1080,
        format: 'png',
        quality: 0.92,
        fileName: 'painterly-sandbox',
        duration: 6,
        fps: 30,
      },
    },
  };
}

export function createDefaultProject(
  options: CreateProjectOptions = {},
): ProjectDocument {
  return createProjectFromCurrentState(
    {
      graph: createDefaultGraph(),
      environment: createDefaultEnvironment(),
      worldEditor: createDefaultWorldEditorState(),
      showcaseMaterials: createDefaultShowcaseMaterialState(),
    },
    options,
  );
}
