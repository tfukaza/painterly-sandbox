import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { get } from 'svelte/store';
import { createDefaultShowcaseMaterialState } from '../src/generator/showcase-material.js';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import { bootstrapProject } from '../src/project/bootstrap.js';
import { projectChange, wholeProjectChange } from '../src/project/change.js';
import {
  applyShowcaseMaterialStateToSlice,
  applyWorldEditorStateToScene,
  replaceShowcaseCompatibilitySlice,
  selectShowcaseCompatibilitySlice,
  selectShowcaseMaterialState,
  selectWorldEditorState,
} from '../src/project/compatibility.js';
import { createDefaultProject } from '../src/project/default-project.js';
import {
  BUILTIN_SCENE_OBJECT_IDS,
  runtimeId,
} from '../src/project/ids.js';
import { deleteSceneObjects } from '../src/project/scene-operations.js';
import {
  PROJECT_RECOVERY_ENVELOPE_VERSION,
  PROJECT_RECOVERY_STORAGE_KEY,
} from '../src/project/persist.js';
import {
  replaceActiveGraph,
  selectActiveGraph,
} from '../src/project/selectors.js';
import { createProjectStore } from '../src/project/store.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { ENVIRONMENT_STORAGE_KEY } from '../src/ui/environment/persist.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { GRAPH_STORAGE_KEY } from '../src/ui/graph/persist.js';
import { SHOWCASE_MATERIAL_STORAGE_KEY } from '../src/ui/showcase-material-state.js';
import { WORLD_EDITOR_STORAGE_KEY } from '../src/ui/world-editor-state.js';

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
}

const PROJECT_ID = runtimeId('project', 'store-test');

describe('project store and history', () => {
  it('commits validated slice changes and reports their renderer impact', () => {
    const store = createProjectStore(
      createDefaultProject({ id: PROJECT_ID }),
    );
    const changes: string[] = [];
    store.onChange((change) => {
      changes.push(`${change.domains.join(',')}:${change.graphChangeClass ?? ''}`);
    });

    assert.equal(
      store.mutateSlice({
        label: 'Change field size',
        change: projectChange('scatter', 'rebuild'),
        select: selectActiveGraph,
        replace: replaceActiveGraph,
        mutate: (graph) => {
          graph.globals.fieldSize += 1;
        },
      }),
      true,
    );
    assert.equal(changes.at(-1), 'scatter:rebuild');
    assert.equal(get(store.history).undoDepth, 1);
    assert.equal(store.undo(), true);
    assert.equal(get(store.history).redoDepth, 1);
    assert.equal(store.redo(), true);
    assert.equal(get(store.history).undoDepth, 1);
    store.dispose();
  });

  it('rejects no-ops and coalesces consecutive edits by key and window', () => {
    let now = 100;
    const store = createProjectStore(
      createDefaultProject({ id: PROJECT_ID }),
      { now: () => now },
    );
    const initial = selectActiveGraph(store.current()).globals.fieldSize;
    const changeFieldSize = (value: number): boolean =>
      store.mutateSlice({
        label: 'Set field size',
        change: projectChange('scatter', 'rebuild'),
        coalesceKey: 'scatter:field-size',
        select: selectActiveGraph,
        replace: replaceActiveGraph,
        mutate: (graph) => {
          graph.globals.fieldSize = value;
        },
      });

    assert.equal(changeFieldSize(initial), false);
    assert.equal(get(store.history).undoDepth, 0);
    assert.equal(changeFieldSize(initial + 1), true);
    now += 200;
    assert.equal(changeFieldSize(initial + 2), true);
    assert.equal(get(store.history).undoDepth, 1);
    assert.equal(store.undo(), true);
    assert.equal(selectActiveGraph(store.current()).globals.fieldSize, initial);
    assert.equal(store.redo(), true);
    assert.equal(
      selectActiveGraph(store.current()).globals.fieldSize,
      initial + 2,
    );
    now += 700;
    assert.equal(changeFieldSize(initial + 3), true);
    assert.equal(get(store.history).undoDepth, 2);
    store.dispose();
  });

  it('supports history-free workspace mutations and atomic project replacement', () => {
    const project = createDefaultProject({ id: PROJECT_ID });
    const store = createProjectStore(project);
    assert.equal(
      store.mutateSlice(
        {
          label: 'Choose transform tool',
          change: projectChange('scene'),
          select: (value) => value.scene,
          replace: (value, scene) => {
            value.scene = scene;
          },
          mutate: (scene) => {
            scene.transformTool = 'scale';
          },
        },
        false,
      ),
      true,
    );
    assert.equal(get(store.history).canUndo, false);

    const reset = createDefaultProject({ id: PROJECT_ID, name: project.name });
    reset.environment.config.lighting.sunAzimuth += 10;
    assert.equal(
      store.replace(reset, { label: 'Reset project', change: wholeProjectChange() }),
      true,
    );
    assert.equal(get(store.history).undoDepth, 1);
    assert.equal(store.undo(), true);
    assert.equal(store.current().scene.transformTool, 'scale');
    store.dispose();
  });

  it('orders scene and scatter commands in one cross-domain history', () => {
    const store = createProjectStore(createDefaultProject({ id: PROJECT_ID }));
    const initialFieldSize = selectActiveGraph(store.current()).globals.fieldSize;

    assert.equal(
      store.mutateSlice({
        label: 'Show cube',
        change: projectChange('scene'),
        select: (project) => project.scene,
        replace: (project, scene) => {
          project.scene = scene;
        },
        mutate: (scene) => {
          scene.objects['object:editor-cube']!.visible = true;
        },
      }),
      true,
    );
    assert.equal(
      store.mutateSlice({
        label: 'Change field size',
        change: projectChange('scatter', 'rebuild'),
        select: selectActiveGraph,
        replace: replaceActiveGraph,
        mutate: (graph) => {
          graph.globals.fieldSize = initialFieldSize + 10;
        },
      }),
      true,
    );
    assert.equal(get(store.history).undoDepth, 2);

    assert.equal(store.undo(), true);
    assert.equal(
      selectActiveGraph(store.current()).globals.fieldSize,
      initialFieldSize,
    );
    assert.equal(
      store.current().scene.objects['object:editor-cube']!.visible,
      true,
    );
    assert.equal(store.undo(), true);
    assert.equal(
      store.current().scene.objects['object:editor-cube']!.visible,
      false,
    );
    store.dispose();
  });
});

describe('project compatibility adapters', () => {
  it('round-trips world-editor and showcase-material state', () => {
    const project = createDefaultProject({ id: PROJECT_ID });
    const world = createDefaultWorldEditorState();
    world.cube.visible = true;
    world.cube.position = [8, 9, 10];
    world.cube.size = [2, 3, 4];
    world.cube.tool = 'scale';
    world.showcaseObjectsVisible = true;
    applyWorldEditorStateToScene(project.scene, world);
    assert.deepEqual(selectWorldEditorState(project), world);

    const showcase = createDefaultShowcaseMaterialState();
    showcase.assignments['specular-cube'] = 'matte-pbr';
    showcase.positions['specular-cylinder-horizontal'] = [17, 18, 19];
    showcase.materials['matte-pbr'].name = 'Round trip PBR';
    const slice = structuredClone(selectShowcaseCompatibilitySlice(project));
    applyShowcaseMaterialStateToSlice(slice, showcase);
    replaceShowcaseCompatibilitySlice(project, slice);
    assert.deepEqual(selectShowcaseMaterialState(project), showcase);
    assert.equal(selectWorldEditorState(project).showcaseObjectsVisible, true);
  });

  it('degrades safely when canonical objects are deleted by the scene editor', () => {
    const project = createDefaultProject({ id: PROJECT_ID });
    deleteSceneObjects(project.scene, [
      BUILTIN_SCENE_OBJECT_IDS.editorCube,
      BUILTIN_SCENE_OBJECT_IDS.specularSphere,
    ]);

    assert.equal(selectWorldEditorState(project).cube.visible, false);
    assert.equal(
      selectShowcaseMaterialState(project).assignments['specular-sphere'],
      'painterly-specular',
    );
    applyWorldEditorStateToScene(project.scene, createDefaultWorldEditorState());
  });
});

describe('project bootstrap', () => {
  it('imports legacy state once and creates verified unified recovery', () => {
    const storage = new MemoryStorage();
    const graph = createDefaultGraph();
    graph.nextId += 4;
    storage.setItem(GRAPH_STORAGE_KEY, JSON.stringify(graph));
    storage.setItem(
      ENVIRONMENT_STORAGE_KEY,
      JSON.stringify(createDefaultEnvironment()),
    );
    storage.setItem(
      WORLD_EDITOR_STORAGE_KEY,
      JSON.stringify(createDefaultWorldEditorState()),
    );
    storage.setItem(
      SHOWCASE_MATERIAL_STORAGE_KEY,
      JSON.stringify(createDefaultShowcaseMaterialState()),
    );

    const result = bootstrapProject(storage);
    assert.equal(result.status.source, 'legacy');
    assert.equal(result.status.persistence, 'ready');
    assert.equal(result.persistenceBlocked, false);
    assert.equal(
      selectActiveGraph(result.project).nextId,
      graph.nextId,
    );
    assert.ok(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY));
    assert.ok(storage.getItem(GRAPH_STORAGE_KEY));
  });

  it('blocks writes and preserves malformed or future recovery data', () => {
    const storage = new MemoryStorage();
    const project = createDefaultProject({ id: PROJECT_ID }) as unknown as Record<
      string,
      unknown
    >;
    project.formatVersion = 99;
    const raw = JSON.stringify({
      formatVersion: PROJECT_RECOVERY_ENVELOPE_VERSION,
      savedAt: '2026-08-01T12:00:00.000Z',
      project,
    });
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);
    const result = bootstrapProject(storage);
    assert.equal(result.status.source, 'blocked-recovery');
    assert.equal(result.status.persistence, 'blocked');
    assert.equal(result.persistenceBlocked, true);
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), raw);
  });
});
