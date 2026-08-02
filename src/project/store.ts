import { get, readable, writable, type Readable } from 'svelte/store';
import {
  bootstrapProject,
  browserProjectStorage,
  type ProjectRuntimeStatus,
} from './bootstrap.js';
import type { ProjectChange } from './change.js';
import {
  createProjectSliceCommand,
  createReplaceProjectCommand,
  type ProjectCommand,
  type ProjectSliceCommandOptions,
  type ReplaceProjectCommandOptions,
} from './commands.js';
import { ProjectHistory, type ProjectHistorySnapshot } from './history.js';
import {
  saveProjectRecovery,
  type ProjectRecoverySaveResult,
  type ProjectStorage,
} from './persist.js';
import type { ProjectDocument } from './types.js';
import { validateProjectDocument } from './validate.js';

type ProjectChangeListener = (
  change: ProjectChange,
  project: ProjectDocument,
) => void;

export interface CreateProjectStoreOptions {
  storage?: ProjectStorage | null;
  status?: ProjectRuntimeStatus;
  persistenceBlocked?: boolean;
  persistenceDebounceMs?: number;
  historyLimit?: number;
  now?: () => number;
}

export interface ProjectStore {
  readonly project: Readable<ProjectDocument>;
  readonly history: Readable<ProjectHistorySnapshot>;
  readonly status: Readable<ProjectRuntimeStatus>;
  current(): ProjectDocument;
  onChange(listener: ProjectChangeListener): () => void;
  commit(command: ProjectCommand, recordHistory?: boolean): boolean;
  mutateSlice<Slice>(
    options: ProjectSliceCommandOptions<Slice>,
    recordHistory?: boolean,
  ): boolean;
  replace(
    replacement: ProjectDocument,
    options: ReplaceProjectCommandOptions,
    recordHistory?: boolean,
  ): boolean;
  undo(): boolean;
  redo(): boolean;
  clearHistory(): void;
  flushRecovery(): ProjectRecoverySaveResult;
  dispose(): void;
}

const DEFAULT_STATUS: ProjectRuntimeStatus = {
  source: 'default',
  persistence: 'unavailable',
  message: null,
  issues: [],
  defaultedLegacyDomains: [],
  recoverySavedAt: null,
};

export function createProjectStore(
  initialProject: ProjectDocument,
  options: CreateProjectStoreOptions = {},
): ProjectStore {
  const initialValidation = validateProjectDocument(initialProject);
  if (!initialValidation.ok) {
    throw new Error(
      `Cannot create project store with invalid state: ${initialValidation.issues.join(' ')}`,
    );
  }
  const projectWritable = writable(initialValidation.project);
  const statusWritable = writable<ProjectRuntimeStatus>(
    structuredClone(options.status ?? DEFAULT_STATUS),
  );
  const historyState = new ProjectHistory(options.historyLimit ?? 100);
  const historyReadable = readable(historyState.snapshot(), (set) =>
    historyState.subscribe(set),
  );
  const listeners = new Set<ProjectChangeListener>();
  const storage = options.storage ?? null;
  const persistenceDebounceMs = options.persistenceDebounceMs ?? 300;
  const now = options.now ?? (() => performance.now());
  let persistenceBlocked = options.persistenceBlocked ?? false;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const publish = (project: ProjectDocument, change: ProjectChange): void => {
    projectWritable.set(project);
    for (const listener of listeners) listener(change, project);
  };

  const flushRecovery = (): ProjectRecoverySaveResult => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!storage || persistenceBlocked) {
      return { ok: false, message: 'Project recovery persistence is unavailable.' };
    }
    const result = saveProjectRecovery(get(projectWritable), storage);
    if (!result.ok) {
      statusWritable.update((status) => ({
        ...status,
        persistence: 'error',
        message: result.message,
        recoverySavedAt: null,
      }));
    } else {
      statusWritable.update((status) => ({
        ...status,
        persistence: 'ready',
        message: status.source === 'blocked-recovery' ? status.message : null,
        recoverySavedAt: result.savedAt,
      }));
    }
    return result;
  };

  const scheduleRecovery = (): void => {
    if (!storage || persistenceBlocked || disposed) return;
    if (saveTimer !== null) clearTimeout(saveTimer);
    if (persistenceDebounceMs <= 0) {
      void flushRecovery();
      return;
    }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      void flushRecovery();
    }, persistenceDebounceMs);
  };

  const applyCommand = (
    command: ProjectCommand,
    direction: 'apply' | 'revert',
  ): ProjectDocument | null => {
    const candidate = command[direction](get(projectWritable));
    const validation = validateProjectDocument(candidate);
    if (!validation.ok) {
      statusWritable.update((status) => ({
        ...status,
        message: `Project command "${command.label}" was rejected: ${validation.issues.join(' ')}`,
      }));
      return null;
    }
    return validation.project;
  };

  const store: ProjectStore = {
    project: { subscribe: projectWritable.subscribe },
    history: historyReadable,
    status: { subscribe: statusWritable.subscribe },
    current: () => get(projectWritable),
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commit(command, recordHistory = true) {
      if (disposed) return false;
      const next = applyCommand(command, 'apply');
      if (!next) return false;
      publish(next, command.change);
      if (recordHistory) historyState.push(command, now());
      scheduleRecovery();
      return true;
    },
    mutateSlice(sliceOptions, recordHistory = true) {
      const command = createProjectSliceCommand(
        get(projectWritable),
        sliceOptions,
      );
      return command ? store.commit(command, recordHistory) : false;
    },
    replace(replacement, replaceOptions, recordHistory = true) {
      const command = createReplaceProjectCommand(
        get(projectWritable),
        replacement,
        replaceOptions,
      );
      return command ? store.commit(command, recordHistory) : false;
    },
    undo() {
      if (disposed) return false;
      const command = historyState.undo();
      if (!command) return false;
      const previous = applyCommand(command, 'revert');
      if (!previous) {
        // A generated inverse should always validate; clear on corruption so
        // the user cannot repeatedly enter the same failed history state.
        historyState.clear();
        return false;
      }
      publish(previous, command.change);
      scheduleRecovery();
      return true;
    },
    redo() {
      if (disposed) return false;
      const command = historyState.redo();
      if (!command) return false;
      const next = applyCommand(command, 'apply');
      if (!next) {
        historyState.clear();
        return false;
      }
      publish(next, command.change);
      scheduleRecovery();
      return true;
    },
    clearHistory: () => historyState.clear(),
    flushRecovery,
    dispose() {
      if (disposed) return;
      if (saveTimer !== null) void flushRecovery();
      disposed = true;
      listeners.clear();
    },
  };
  return store;
}

const browserStorage = browserProjectStorage();
const browserBootstrap = bootstrapProject(browserStorage);

export const projectStore = createProjectStore(browserBootstrap.project, {
  storage: browserStorage,
  status: browserBootstrap.status,
  persistenceBlocked: browserBootstrap.persistenceBlocked,
});

export const project = projectStore.project;
export const projectHistory = projectStore.history;
export const projectStatus = projectStore.status;

export function currentProject(): ProjectDocument {
  return projectStore.current();
}

export function onProjectChange(listener: ProjectChangeListener): () => void {
  return projectStore.onChange(listener);
}

export function mutateProjectSlice<Slice>(
  options: ProjectSliceCommandOptions<Slice>,
  recordHistory = true,
): boolean {
  return projectStore.mutateSlice(options, recordHistory);
}

export function replaceCurrentProject(
  replacement: ProjectDocument,
  options: ReplaceProjectCommandOptions,
  recordHistory = true,
): boolean {
  return projectStore.replace(replacement, options, recordHistory);
}

export function undoProject(): boolean {
  return projectStore.undo();
}

export function redoProject(): boolean {
  return projectStore.redo();
}

export function clearProjectHistory(): void {
  projectStore.clearHistory();
}

export function flushProjectRecovery(): ProjectRecoverySaveResult {
  return projectStore.flushRecovery();
}
