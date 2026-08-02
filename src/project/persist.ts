import { migrateProjectDocument } from './migrations.js';
import type { ProjectDocument } from './types.js';
import { validateProjectDocument } from './validate.js';

export const PROJECT_RECOVERY_STORAGE_KEY =
  'painterly-sandbox:project-recovery:v1';
export const PROJECT_RECOVERY_ENVELOPE_VERSION = 1 as const;

export interface ProjectStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ProjectRecoveryEnvelopeV1 {
  formatVersion: typeof PROJECT_RECOVERY_ENVELOPE_VERSION;
  savedAt: string;
  project: ProjectDocument;
}

export type ProjectRecoveryLoadResult =
  | { status: 'missing' }
  | { status: 'unavailable'; message: string }
  | {
      status: 'loaded';
      project: ProjectDocument;
      savedAt: string;
      migratedFrom: number | null;
    }
  | { status: 'error'; message: string; raw: string };

export type ProjectRecoverySaveResult =
  | { ok: true; savedAt: string }
  | { ok: false; message: string };

function defaultStorage(): ProjectStorage | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function parseRecoveryEnvelope(raw: string): ProjectRecoveryLoadResult {
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw) as unknown;
  } catch {
    return { status: 'error', message: 'Recovery data is not valid JSON.', raw };
  }
  if (typeof candidate !== 'object' || candidate === null) {
    return { status: 'error', message: 'Recovery data must be an object.', raw };
  }
  const envelope = candidate as {
    formatVersion?: unknown;
    savedAt?: unknown;
    project?: unknown;
  };
  if (envelope.formatVersion !== PROJECT_RECOVERY_ENVELOPE_VERSION) {
    return {
      status: 'error',
      message: `Unsupported recovery envelope version ${String(envelope.formatVersion)}.`,
      raw,
    };
  }
  if (
    typeof envelope.savedAt !== 'string' ||
    !Number.isFinite(Date.parse(envelope.savedAt))
  ) {
    return { status: 'error', message: 'Recovery savedAt is invalid.', raw };
  }
  const migration = migrateProjectDocument(envelope.project);
  if (!migration.ok) {
    return {
      status: 'error',
      message: migration.message,
      raw,
    };
  }
  return {
    status: 'loaded',
    project: migration.project,
    savedAt: envelope.savedAt,
    migratedFrom: migration.migratedFrom,
  };
}

export function serializeProjectRecovery(
  project: ProjectDocument,
  savedAt = new Date().toISOString(),
): string {
  const validation = validateProjectDocument(project);
  if (!validation.ok) {
    throw new Error(`Cannot save an invalid project: ${validation.issues.join(' ')}`);
  }
  if (!Number.isFinite(Date.parse(savedAt)))
    throw new Error('Cannot save project recovery with an invalid timestamp.');
  const envelope: ProjectRecoveryEnvelopeV1 = {
    formatVersion: PROJECT_RECOVERY_ENVELOPE_VERSION,
    savedAt,
    project: validation.project,
  };
  return JSON.stringify(envelope);
}

export function loadProjectRecovery(
  storage: ProjectStorage | null = defaultStorage(),
): ProjectRecoveryLoadResult {
  if (!storage) {
    return { status: 'unavailable', message: 'Browser storage is unavailable.' };
  }
  let raw: string | null;
  try {
    raw = storage.getItem(PROJECT_RECOVERY_STORAGE_KEY);
  } catch (error) {
    return {
      status: 'unavailable',
      message: error instanceof Error ? error.message : String(error),
    };
  }
  return raw === null ? { status: 'missing' } : parseRecoveryEnvelope(raw);
}

export function saveProjectRecovery(
  project: ProjectDocument,
  storage: ProjectStorage | null = defaultStorage(),
  savedAt = new Date().toISOString(),
): ProjectRecoverySaveResult {
  if (!storage) return { ok: false, message: 'Browser storage is unavailable.' };
  let raw: string;
  try {
    raw = serializeProjectRecovery(project, savedAt);
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
  try {
    storage.setItem(PROJECT_RECOVERY_STORAGE_KEY, raw);
    const verification = loadProjectRecovery(storage);
    if (verification.status !== 'loaded') {
      return {
        ok: false,
        message:
          verification.status === 'error' || verification.status === 'unavailable'
            ? verification.message
            : 'Recovery write could not be read back.',
      };
    }
    if (verification.project.id !== project.id || verification.savedAt !== savedAt) {
      return { ok: false, message: 'Recovery write verification did not match.' };
    }
    return { ok: true, savedAt };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
