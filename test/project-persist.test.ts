import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import { PROJECT_DOCUMENT_VERSION } from '../src/project/types.js';
import {
  PROJECT_RECOVERY_ENVELOPE_VERSION,
  PROJECT_RECOVERY_STORAGE_KEY,
  loadProjectRecovery,
  saveProjectRecovery,
} from '../src/project/persist.js';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, String(value)); }
}

const PROJECT_ID = runtimeId('project', 'recovery-test');
const SAVED_AT = '2026-08-01T12:34:56.000Z';

describe('project recovery persistence', () => {
  it('saves, verifies, and reloads an exact current project snapshot', () => {
    const storage = new MemoryStorage();
    const project = createDefaultProject({ id: PROJECT_ID });
    assert.deepEqual(saveProjectRecovery(project, storage, SAVED_AT), { ok: true, savedAt: SAVED_AT });
    const loaded = loadProjectRecovery(storage);
    assert.equal(loaded.status, 'loaded');
    if (loaded.status === 'loaded') {
      assert.equal(loaded.savedAt, SAVED_AT);
      assert.deepEqual(loaded.project, project);
      assert.notEqual(loaded.project, project);
    }
  });

  it('returns malformed recovery data verbatim and never deletes it', () => {
    const storage = new MemoryStorage();
    const raw = '{not-json';
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);
    assert.deepEqual(loadProjectRecovery(storage), {
      status: 'error',
      message: 'Recovery data is not valid JSON.',
      raw,
    });
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), raw);
  });

  it('migrates older recovery data without overwriting its stored source', () => {
    const storage = new MemoryStorage();
    const project = createDefaultProject({ id: PROJECT_ID }) as unknown as Record<string, unknown>;
    project.formatVersion = 7;
    const raw = JSON.stringify({
      formatVersion: PROJECT_RECOVERY_ENVELOPE_VERSION,
      savedAt: SAVED_AT,
      project,
    });
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);
    const loaded = loadProjectRecovery(storage);
    assert.equal(loaded.status, 'loaded');
    if (loaded.status === 'loaded') {
      assert.equal(loaded.migratedFrom, 7);
      assert.equal(loaded.project.formatVersion, PROJECT_DOCUMENT_VERSION);
    }
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), raw);
  });

  it('preserves future recovery data verbatim and blocks it', () => {
    const storage = new MemoryStorage();
    const project = createDefaultProject({ id: PROJECT_ID }) as unknown as Record<string, unknown>;
    project.formatVersion = 99;
    const raw = JSON.stringify({
      formatVersion: PROJECT_RECOVERY_ENVELOPE_VERSION,
      savedAt: SAVED_AT,
      project,
    });
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);
    const loaded = loadProjectRecovery(storage);
    assert.equal(loaded.status, 'error');
    if (loaded.status === 'error') assert.match(loaded.message, /newer than supported/);
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), raw);
  });

  it('does not overwrite a previous recovery snapshot with an invalid project', () => {
    const storage = new MemoryStorage();
    const valid = createDefaultProject({ id: PROJECT_ID });
    assert.equal(saveProjectRecovery(valid, storage, SAVED_AT).ok, true);
    const previous = storage.getItem(PROJECT_RECOVERY_STORAGE_KEY);
    const invalid = structuredClone(valid);
    invalid.cameras.activeCameraId = runtimeId('camera', 'missing');
    assert.equal(saveProjectRecovery(invalid, storage, SAVED_AT).ok, false);
    assert.equal(storage.getItem(PROJECT_RECOVERY_STORAGE_KEY), previous);
  });
});
