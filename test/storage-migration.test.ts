import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import {
  ENVIRONMENT_STORAGE_KEY,
  LEGACY_ENVIRONMENT_STORAGE_KEY,
  clearStoredEnvironment,
  loadStoredEnvironment,
} from '../src/ui/environment/persist.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import {
  GRAPH_STORAGE_KEY,
  LEGACY_GRAPH_STORAGE_KEY,
  PREVIOUS_GRAPH_STORAGE_KEY,
  clearStoredGraph,
  loadStoredGraph,
} from '../src/ui/graph/persist.js';
import {
  LEGACY_WORLD_EDITOR_STORAGE_KEY,
  WORLD_EDITOR_STORAGE_KEY,
  clearStoredWorldEditorState,
  loadStoredWorldEditorState,
} from '../src/ui/world-editor-state.js';

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function installStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage,
  });
  return storage;
}

function graphV39(): Record<string, unknown> {
  const graph = structuredClone(createDefaultGraph()) as unknown as Record<string, unknown>;
  graph.version = 39;
  const globals = graph.globals as Record<string, unknown>;
  (globals.stages as Record<string, boolean>).detailPbr = true;
  globals.detail = { normalStrength: 1 };
  globals.pbr = { metallic: 0, roughness: 0.7 };
  for (const value of graph.nodes as Array<Record<string, unknown>>) {
    const params = value.params as Record<string, unknown>;
    if (value.kind === 'output') params.groundShading = 'illustration';
    if (value.kind === 'blade-material') params.shadingMode = 'inherit';
  }
  return graph;
}

afterEach(() => {
  if (originalStorage)
    Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else
    Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('Painterly Sandbox storage namespace migration', () => {
  it('moves valid Terrain Lab state into the current namespace', () => {
    const storage = installStorage();
    const environment = createDefaultEnvironment();
    const world = createDefaultWorldEditorState();

    storage.setItem(LEGACY_GRAPH_STORAGE_KEY, JSON.stringify(graphV39()));
    const graph = loadStoredGraph();
    assert.equal(graph?.version, 40);
    assert.notEqual(storage.getItem(GRAPH_STORAGE_KEY), null);
    assert.equal(storage.getItem(LEGACY_GRAPH_STORAGE_KEY), null);

    storage.setItem(LEGACY_ENVIRONMENT_STORAGE_KEY, JSON.stringify(environment));
    assert.deepEqual(loadStoredEnvironment(), environment);
    assert.equal(storage.getItem(ENVIRONMENT_STORAGE_KEY), JSON.stringify(environment));
    assert.equal(storage.getItem(LEGACY_ENVIRONMENT_STORAGE_KEY), null);

    storage.setItem(LEGACY_WORLD_EDITOR_STORAGE_KEY, JSON.stringify(world));
    assert.deepEqual(loadStoredWorldEditorState(), world);
    assert.equal(storage.getItem(WORLD_EDITOR_STORAGE_KEY), JSON.stringify(world));
    assert.equal(storage.getItem(LEGACY_WORLD_EDITOR_STORAGE_KEY), null);
  });

  it('migrates the previous graph key before the original key', () => {
    const storage = installStorage();
    const previous = graphV39();
    const original = graphV39();
    (original as { nextId?: number }).nextId = 999;
    storage.setItem(PREVIOUS_GRAPH_STORAGE_KEY, JSON.stringify(previous));
    storage.setItem(LEGACY_GRAPH_STORAGE_KEY, JSON.stringify(original));

    const loaded = loadStoredGraph();
    assert.equal(loaded?.nextId, previous.nextId);
    assert.equal(storage.getItem(PREVIOUS_GRAPH_STORAGE_KEY), null);
    assert.notEqual(storage.getItem(LEGACY_GRAPH_STORAGE_KEY), null);
  });

  it('prefers current data, removes invalid legacy data, and clears every key', () => {
    const storage = installStorage();
    const currentGraph = createDefaultGraph();
    currentGraph.nextId += 10;
    storage.setItem(GRAPH_STORAGE_KEY, JSON.stringify(currentGraph));
    storage.setItem(PREVIOUS_GRAPH_STORAGE_KEY, JSON.stringify(graphV39()));
    assert.deepEqual(loadStoredGraph(), currentGraph);
    assert.notEqual(storage.getItem(PREVIOUS_GRAPH_STORAGE_KEY), null);

    storage.removeItem(GRAPH_STORAGE_KEY);
    storage.removeItem(PREVIOUS_GRAPH_STORAGE_KEY);
    storage.setItem(LEGACY_GRAPH_STORAGE_KEY, '{invalid');
    assert.equal(loadStoredGraph(), null);
    assert.equal(storage.getItem(LEGACY_GRAPH_STORAGE_KEY), null);

    for (const key of [
      GRAPH_STORAGE_KEY,
      PREVIOUS_GRAPH_STORAGE_KEY,
      LEGACY_GRAPH_STORAGE_KEY,
      ENVIRONMENT_STORAGE_KEY,
      LEGACY_ENVIRONMENT_STORAGE_KEY,
      WORLD_EDITOR_STORAGE_KEY,
      LEGACY_WORLD_EDITOR_STORAGE_KEY,
    ]) storage.setItem(key, '{}');

    clearStoredGraph();
    clearStoredEnvironment();
    clearStoredWorldEditorState();
    for (const key of [
      GRAPH_STORAGE_KEY,
      PREVIOUS_GRAPH_STORAGE_KEY,
      LEGACY_GRAPH_STORAGE_KEY,
      ENVIRONMENT_STORAGE_KEY,
      LEGACY_ENVIRONMENT_STORAGE_KEY,
      WORLD_EDITOR_STORAGE_KEY,
      LEGACY_WORLD_EDITOR_STORAGE_KEY,
    ]) assert.equal(storage.getItem(key), null);
  });
});
