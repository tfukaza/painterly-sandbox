import { createDefaultProject } from './default-project.js';
import {
  importLegacyProjectFromStorage,
  type LegacyProjectDomain,
} from './legacy-import.js';
import {
  loadProjectRecovery,
  saveProjectRecovery,
  type ProjectStorage,
} from './persist.js';
import type { ProjectDocument } from './types.js';

export type ProjectBootstrapSource =
  | 'recovery'
  | 'legacy'
  | 'default'
  | 'blocked-recovery';

export type ProjectPersistenceState =
  | 'ready'
  | 'unavailable'
  | 'blocked'
  | 'error';

export interface ProjectRuntimeStatus {
  source: ProjectBootstrapSource;
  persistence: ProjectPersistenceState;
  message: string | null;
  issues: string[];
  defaultedLegacyDomains: LegacyProjectDomain[];
  recoverySavedAt: string | null;
}

export interface ProjectBootstrapResult {
  project: ProjectDocument;
  status: ProjectRuntimeStatus;
  persistenceBlocked: boolean;
}

export function browserProjectStorage(): ProjectStorage | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function defaultResult(message: string | null): ProjectBootstrapResult {
  return {
    project: createDefaultProject(),
    status: {
      source: 'default',
      persistence: 'unavailable',
      message,
      issues: [],
      defaultedLegacyDomains: [],
      recoverySavedAt: null,
    },
    persistenceBlocked: true,
  };
}

export function bootstrapProject(
  storage: ProjectStorage | null,
): ProjectBootstrapResult {
  if (!storage) return defaultResult('Browser storage is unavailable.');
  const recovery = loadProjectRecovery(storage);
  if (recovery.status === 'loaded') {
    return {
      project: recovery.project,
      status: {
        source: 'recovery',
        persistence: 'ready',
        message: null,
        issues: [],
        defaultedLegacyDomains: [],
        recoverySavedAt: recovery.savedAt,
      },
      persistenceBlocked: false,
    };
  }
  if (recovery.status === 'error') {
    let fallback: ReturnType<typeof importLegacyProjectFromStorage> | null = null;
    try {
      fallback = importLegacyProjectFromStorage(storage);
    } catch {
      // The recovery payload remains the authority even if fallback reads fail.
    }
    return {
      project: fallback?.project ?? createDefaultProject(),
      status: {
        source: 'blocked-recovery',
        persistence: 'blocked',
        message: `Stored project recovery could not be loaded: ${recovery.message} Changes will not be saved.`,
        issues: fallback?.issues ?? [],
        defaultedLegacyDomains: fallback?.defaultedDomains ?? [],
        recoverySavedAt: null,
      },
      persistenceBlocked: true,
    };
  }
  if (recovery.status === 'unavailable') return defaultResult(recovery.message);

  let imported: ReturnType<typeof importLegacyProjectFromStorage>;
  try {
    imported = importLegacyProjectFromStorage(storage);
  } catch (error) {
    return defaultResult(error instanceof Error ? error.message : String(error));
  }
  const hasLegacySources = Object.keys(imported.sourceKeys).length > 0;
  const save = saveProjectRecovery(imported.project, storage);
  return {
    project: imported.project,
    status: {
      source: hasLegacySources ? 'legacy' : 'default',
      persistence: save.ok ? 'ready' : 'error',
      message: save.ok ? null : save.message,
      issues: imported.issues,
      defaultedLegacyDomains: imported.defaultedDomains,
      recoverySavedAt: save.ok ? save.savedAt : null,
    },
    persistenceBlocked: !save.ok,
  };
}
