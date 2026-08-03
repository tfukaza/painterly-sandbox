import { TERRAIN_WORLD_SIZE } from '../generator/terrain-normal.js';
import {
  createDefaultWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';
import { createDefaultEnvironment } from '../ui/environment/presets.js';
import type { MeadowEnvironmentConfig } from '../ui/environment/types.js';
import { createDefaultGraph } from '../ui/graph/default-graph.js';
import type { MeadowGraphDoc } from '../ui/graph/types.js';
import { createMaterialGraph } from '../materials/graph.js';
import { createIbrMaterialDefinition } from '../materials/ibr/presets.js';
import type { IbrSurfaceKind } from '../materials/ibr/types.js';
import { createDefaultTerrain } from '../terrain/heightfield.js';
import {
  BUILTIN_MATERIAL_ASSET_IDS,
  BUILTIN_SCENE_OBJECT_IDS,
  DEFAULT_CAMERA_ID,
  DEFAULT_SCATTER_ASSET_ID,
  createProjectId,
  type ProjectId,
  type SceneObjectId,
} from './ids.js';
import {
  PROJECT_CAMERAS_VERSION,
  PROJECT_ASSET_LIBRARY_VERSION,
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
}

export interface CreateProjectOptions {
  id?: ProjectId;
  name?: string;
}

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
    reflectionSourceId: null,
    transform,
    materialSlots,
  };
}

function createScene(
  worldEditor: WorldEditorState,
  terrainSize: readonly [number, number],
): ProjectDocument['scene'] {
  const objects: Record<string, ProjectSceneObjectV1> = {};
  const add = (object: ProjectSceneObjectV1): void => {
    object.order = Object.keys(objects).length;
    objects[object.id] = object;
  };

  add({
    id: BUILTIN_SCENE_OBJECT_IDS.terrain,
    name: 'Terrain',
    parentId: null,
    order: 0,
    visible: true,
    source: { kind: 'terrain' },
    reflectionSourceId: null,
    transform: {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: [],
  });

  add(
    sceneObject(
      BUILTIN_SCENE_OBJECT_IDS.defaultCube,
      'Cube',
      'cube',
      worldEditor.cube.visible,
      {
        position: [...worldEditor.cube.position],
        rotation: [0, 0, 0],
        scale: [...worldEditor.cube.size],
      },
      [{
        slot: 0,
        name: 'Material',
        materialId: BUILTIN_MATERIAL_ASSET_IDS.ibrDiffuse,
      }],
    ),
  );

  add({
    id: BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe,
    name: 'Reflection Probe',
    parentId: null,
    order: 0,
    visible: true,
    source: {
      kind: 'reflection-probe',
      shape: 'sphere',
      radius: Math.hypot(terrainSize[0] * 0.5, terrainSize[1] * 0.5) * 1.1,
      resolution: 256,
      priority: 0,
    },
    reflectionSourceId: null,
    transform: {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    materialSlots: [],
  });

  return {
    version: PROJECT_SCENE_VERSION,
    rootObjectIds: Object.values(objects).map((object) => object.id),
    objects,
    transformTool: worldEditor.cube.tool,
  };
}

export function createProjectFromCurrentState(
  state: CurrentProjectState,
  options: CreateProjectOptions = {},
): ProjectDocument {
  const projectId = options.id ?? createProjectId();
  const scatterId = DEFAULT_SCATTER_ASSET_ID;
  const cameraId = DEFAULT_CAMERA_ID;
  const terrain = createDefaultTerrain([TERRAIN_WORLD_SIZE, TERRAIN_WORLD_SIZE]);
  const builtinKinds = Object.entries(BUILTIN_MATERIAL_ASSET_IDS) as Array<
    [keyof typeof BUILTIN_MATERIAL_ASSET_IDS, (typeof BUILTIN_MATERIAL_ASSET_IDS)[keyof typeof BUILTIN_MATERIAL_ASSET_IDS]]
  >;
  const kindByKey: Record<keyof typeof BUILTIN_MATERIAL_ASSET_IDS, IbrSurfaceKind> = {
    ibrDiffuse: 'ibr-diffuse',
    ibrSpecular: 'ibr-specular',
    ibrGlossy: 'ibr-glossy',
    ibrGlass: 'ibr-glass',
  };

  return {
    formatVersion: PROJECT_DOCUMENT_VERSION,
    id: projectId,
    name: options.name?.trim() || 'Illustration Meadow',
    scene: createScene(state.worldEditor, terrain.size),
    terrain,
    models: {
      version: PROJECT_MODELS_VERSION,
      assets: {},
    },
    materials: {
      version: PROJECT_MATERIALS_VERSION,
      assets: Object.fromEntries(builtinKinds.map(([key, id]) => {
        const definition = createIbrMaterialDefinition(kindByKey[key]);
        return [id, { id, name: definition.name, graph: createMaterialGraph(definition) }];
      })),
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
    assetLibrary: {
      version: PROJECT_ASSET_LIBRARY_VERSION,
      folders: {},
      assetFolders: {},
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
    },
    options,
  );
}

export function createBlankProject(
  options: CreateProjectOptions = {},
): ProjectDocument {
  const project = createDefaultProject({ name: 'Untitled Scene', ...options });
  const scatter = project.scatter.assets[project.scatter.activeAssetId]!;
  scatter.name = 'Empty Particles';
  for (const node of scatter.graph.nodes) {
    if ('enabled' in node) node.enabled = false;
  }
  for (const key of Object.keys(scatter.graph.globals.stages) as Array<keyof typeof scatter.graph.globals.stages>) {
    scatter.graph.globals.stages[key] = false;
  }
  return project;
}
