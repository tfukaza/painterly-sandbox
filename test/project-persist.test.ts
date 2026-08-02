import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultShowcaseMaterialState } from '../src/generator/showcase-material.js';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import { importLegacyProjectFromStorage } from '../src/project/legacy-import.js';
import {
  PROJECT_RECOVERY_ENVELOPE_VERSION,
  PROJECT_RECOVERY_STORAGE_KEY,
  loadProjectRecovery,
  saveProjectRecovery,
} from '../src/project/persist.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import {
  ENVIRONMENT_STORAGE_KEY,
  LEGACY_ENVIRONMENT_STORAGE_KEY,
} from '../src/ui/environment/persist.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import {
  GRAPH_STORAGE_KEY,
  LEGACY_GRAPH_STORAGE_KEY,
} from '../src/ui/graph/persist.js';
import {
  LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
  SHOWCASE_MATERIAL_STORAGE_KEY,
} from '../src/ui/showcase-material-state.js';
import {
  LEGACY_WORLD_EDITOR_STORAGE_KEY,
  WORLD_EDITOR_STORAGE_KEY,
} from '../src/ui/world-editor-state.js';

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
}

const PROJECT_ID = runtimeId('project', 'recovery-test');
const SAVED_AT = '2026-08-01T12:34:56.000Z';

describe('project recovery persistence', () => {
  it('saves, verifies, and reloads a complete project snapshot', () => {
    const storage = new MemoryStorage();
    const project = createDefaultProject({ id: PROJECT_ID });

    assert.deepEqual(saveProjectRecovery(project, storage, SAVED_AT), {
      ok: true,
      savedAt: SAVED_AT,
    });
    const loaded = loadProjectRecovery(storage);
    assert.equal(loaded.status, 'loaded');
    if (loaded.status === 'loaded') {
      assert.equal(loaded.savedAt, SAVED_AT);
      assert.equal(loaded.migratedFrom, null);
      assert.deepEqual(loaded.project, project);
      assert.notEqual(loaded.project, project);
    }
  });

  it('returns malformed recovery data verbatim and never deletes it', () => {
    const storage = new MemoryStorage();
    const raw = '{not-json';
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);

    const loaded = loadProjectRecovery(storage);
    assert.deepEqual(loaded, {
      status: 'error',
      message: 'Recovery data is not valid JSON.',
      raw,
    });
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), raw);
  });

  it('preserves a future-version recovery payload for a newer application', () => {
    const storage = new MemoryStorage();
    const project = createDefaultProject({ id: PROJECT_ID }) as unknown as Record<
      string,
      unknown
    >;
    project.formatVersion = 99;
    const raw = JSON.stringify({
      formatVersion: PROJECT_RECOVERY_ENVELOPE_VERSION,
      savedAt: SAVED_AT,
      project,
    });
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);

    const loaded = loadProjectRecovery(storage);
    assert.equal(loaded.status, 'error');
    if (loaded.status === 'error') {
      assert.match(loaded.message, /newer than supported/);
      assert.equal(loaded.raw, raw);
    }
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), raw);
  });

  it('does not overwrite a previous recovery snapshot with an invalid project', () => {
    const storage = new MemoryStorage();
    const valid = createDefaultProject({ id: PROJECT_ID });
    assert.equal(saveProjectRecovery(valid, storage, SAVED_AT).ok, true);
    const previous = storage.getItem(PROJECT_RECOVERY_STORAGE_KEY);
    assert.ok(previous);

    const invalid = structuredClone(valid);
    invalid.cameras.activeCameraId = runtimeId('camera', 'missing');
    const result = saveProjectRecovery(invalid, storage, SAVED_AT);
    assert.equal(result.ok, false);
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), previous);
  });

  it('imports current and legacy storage without modifying any source key', () => {
    const storage = new MemoryStorage();
    const graph = createDefaultGraph();
    graph.nextId += 8;
    const environment = createDefaultEnvironment();
    const worldEditor = createDefaultWorldEditorState();
    const showcaseMaterials = createDefaultShowcaseMaterialState();

    const values = new Map<string, string>([
      [GRAPH_STORAGE_KEY, JSON.stringify(graph)],
      [LEGACY_GRAPH_STORAGE_KEY, JSON.stringify(createDefaultGraph())],
      [LEGACY_ENVIRONMENT_STORAGE_KEY, JSON.stringify(environment)],
      [WORLD_EDITOR_STORAGE_KEY, JSON.stringify(worldEditor)],
      [
        LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
        JSON.stringify(showcaseMaterials),
      ],
    ]);
    for (const [key, value] of values) storage.setItem(key, value);

    const imported = importLegacyProjectFromStorage(storage, { id: PROJECT_ID });
    assert.deepEqual(imported.defaultedDomains, []);
    assert.deepEqual(imported.sourceKeys, {
      graph: GRAPH_STORAGE_KEY,
      environment: LEGACY_ENVIRONMENT_STORAGE_KEY,
      worldEditor: WORLD_EDITOR_STORAGE_KEY,
      showcaseMaterials: LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
    });
    assert.equal(
      imported.project.scatter.assets['scatter:illustration-meadow']?.graph
        .nextId,
      graph.nextId,
    );
    for (const [key, value] of values)
      assert.equal(storage.getItem(key), value);
    assert.equal(storage.getItem(ENVIRONMENT_STORAGE_KEY), null);
    assert.equal(storage.getItem(LEGACY_WORLD_EDITOR_STORAGE_KEY), null);
    assert.equal(storage.getItem(SHOWCASE_MATERIAL_STORAGE_KEY), null);
  });
});
