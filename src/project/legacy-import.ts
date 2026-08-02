import {
  SHOWCASE_MATERIAL_STATE_VERSION,
  createDefaultShowcaseMaterialState,
  normalizeShowcaseMaterialState,
} from '../generator/showcase-material.js';
import {
  createDefaultWorldEditorState,
  normalizeWorldEditorState,
} from '../generator/world-editor.js';
import { createDefaultEnvironment } from '../ui/environment/presets.js';
import {
  ENVIRONMENT_STORAGE_KEY,
  LEGACY_ENVIRONMENT_STORAGE_KEY,
  validateEnvironmentConfig,
} from '../ui/environment/persist.js';
import { createDefaultGraph } from '../ui/graph/default-graph.js';
import {
  GRAPH_STORAGE_KEY,
  LEGACY_GRAPH_STORAGE_KEY,
  validateGraph,
} from '../ui/graph/persist.js';
import {
  LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
  SHOWCASE_MATERIAL_STORAGE_KEY,
} from '../ui/showcase-material-state.js';
import {
  LEGACY_WORLD_EDITOR_STORAGE_KEY,
  WORLD_EDITOR_STORAGE_KEY,
} from '../ui/world-editor-state.js';
import {
  createProjectFromCurrentState,
  type CreateProjectOptions,
} from './default-project.js';
import type { ProjectDocument } from './types.js';

export type LegacyProjectDomain =
  | 'graph'
  | 'environment'
  | 'worldEditor'
  | 'showcaseMaterials';

export interface LegacyProjectSources {
  graph?: unknown;
  environment?: unknown;
  worldEditor?: unknown;
  showcaseMaterials?: unknown;
}

export interface LegacyProjectImportResult {
  project: ProjectDocument;
  defaultedDomains: LegacyProjectDomain[];
  issues: string[];
}

export interface ProjectStorageReader {
  getItem(key: string): string | null;
}

export interface LegacyStorageImportResult extends LegacyProjectImportResult {
  sourceKeys: Partial<Record<LegacyProjectDomain, string>>;
}

function currentShowcaseState(candidate: unknown): boolean {
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    (candidate as { version?: unknown }).version ===
      SHOWCASE_MATERIAL_STATE_VERSION
  );
}

export function importLegacyProjectState(
  sources: LegacyProjectSources,
  options: CreateProjectOptions = {},
): LegacyProjectImportResult {
  const issues: string[] = [];
  const defaultedDomains: LegacyProjectDomain[] = [];
  const graph = validateGraph(sources.graph);
  if (!graph) {
    defaultedDomains.push('graph');
    issues.push('Legacy graph was missing or invalid; the default graph was used.');
  }
  const environment = validateEnvironmentConfig(sources.environment);
  if (!environment) {
    defaultedDomains.push('environment');
    issues.push(
      'Legacy environment was missing or invalid; the default environment was used.',
    );
  }
  const worldEditor = normalizeWorldEditorState(sources.worldEditor);
  if (!worldEditor) {
    defaultedDomains.push('worldEditor');
    issues.push(
      'Legacy world-editor state was missing or invalid; its defaults were used.',
    );
  }
  const showcaseMaterials = currentShowcaseState(sources.showcaseMaterials)
    ? normalizeShowcaseMaterialState(sources.showcaseMaterials)
    : null;
  if (!showcaseMaterials) {
    defaultedDomains.push('showcaseMaterials');
    issues.push(
      'Legacy showcase materials were missing or invalid; their defaults were used.',
    );
  }

  return {
    project: createProjectFromCurrentState(
      {
        graph: graph ?? createDefaultGraph(),
        environment: environment ?? createDefaultEnvironment(),
        worldEditor: worldEditor ?? createDefaultWorldEditorState(),
        showcaseMaterials:
          showcaseMaterials ?? createDefaultShowcaseMaterialState(),
      },
      options,
    ),
    defaultedDomains,
    issues,
  };
}

const STORAGE_KEYS: Record<
  LegacyProjectDomain,
  readonly [current: string, legacy: string]
> = {
  graph: [GRAPH_STORAGE_KEY, LEGACY_GRAPH_STORAGE_KEY],
  environment: [ENVIRONMENT_STORAGE_KEY, LEGACY_ENVIRONMENT_STORAGE_KEY],
  worldEditor: [WORLD_EDITOR_STORAGE_KEY, LEGACY_WORLD_EDITOR_STORAGE_KEY],
  showcaseMaterials: [
    SHOWCASE_MATERIAL_STORAGE_KEY,
    LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
  ],
};

export function importLegacyProjectFromStorage(
  storage: ProjectStorageReader,
  options: CreateProjectOptions = {},
): LegacyStorageImportResult {
  const sources: LegacyProjectSources = {};
  const sourceKeys: Partial<Record<LegacyProjectDomain, string>> = {};
  const readIssues: string[] = [];

  for (const domain of Object.keys(STORAGE_KEYS) as LegacyProjectDomain[]) {
    const [currentKey, legacyKey] = STORAGE_KEYS[domain];
    const current = storage.getItem(currentKey);
    const sourceKey = current !== null ? currentKey : legacyKey;
    const raw = current ?? storage.getItem(legacyKey);
    if (raw === null) continue;
    sourceKeys[domain] = sourceKey;
    try {
      sources[domain] = JSON.parse(raw) as unknown;
    } catch {
      readIssues.push(`${domain} storage at ${sourceKey} is not valid JSON.`);
    }
  }

  const result = importLegacyProjectState(sources, options);
  return {
    ...result,
    issues: [...readIssues, ...result.issues],
    sourceKeys,
  };
}
