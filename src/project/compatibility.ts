import {
  WORLD_EDITOR_STATE_VERSION,
  createDefaultWorldEditorState,
  normalizeWorldEditorState,
  type WorldEditorState,
} from '../generator/world-editor.js';
import {
  BUILTIN_SCENE_OBJECT_IDS,
  type SceneObjectId,
} from './ids.js';
import type {
  ProjectDocument,
  ProjectSceneObjectV1,
  ProjectSceneV1,
} from './types.js';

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
    rustedCarVisible: false,
    stopSignVisible: false,
    interactionSphereVisible: false,
    showcaseObjectsVisible: false,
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
}
