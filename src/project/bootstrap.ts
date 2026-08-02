import { createDefaultProject } from './default-project.js';
import {
  loadProjectRecovery,
  saveProjectRecovery,
  type ProjectStorage,
} from './persist.js';
import type { ProjectDocument } from './types.js';

export type ProjectBootstrapSource =
  | 'recovery'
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
        recoverySavedAt: recovery.savedAt,
      },
      persistenceBlocked: false,
    };
  }
  if (recovery.status === 'error') {
    return {
      project: createDefaultProject(),
      status: {
        source: 'blocked-recovery',
        persistence: 'blocked',
        message: `Stored project recovery could not be loaded: ${recovery.message} Changes will not be saved.`,
        issues: [],
        recoverySavedAt: null,
      },
      persistenceBlocked: true,
    };
  }
  if (recovery.status === 'unavailable') return defaultResult(recovery.message);

  const project = createDefaultProject();
  const save = saveProjectRecovery(project, storage);
  return {
    project,
    status: {
      source: 'default',
      persistence: save.ok ? 'ready' : 'error',
      message: save.ok ? null : save.message,
      issues: [],
      recoverySavedAt: save.ok ? save.savedAt : null,
    },
    persistenceBlocked: !save.ok,
  };
}
