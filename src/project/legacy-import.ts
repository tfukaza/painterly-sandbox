import {
  createDefaultWorldEditorState,
  normalizeWorldEditorState,
} from '../generator/world-editor.js';
import { createMaterialGraph } from '../materials/graph.js';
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
  PREVIOUS_GRAPH_STORAGE_KEY,
  validateGraph,
} from '../ui/graph/persist.js';
import {
  LEGACY_WORLD_EDITOR_STORAGE_KEY,
  WORLD_EDITOR_STORAGE_KEY,
} from '../ui/world-editor-state.js';
import {
  createProjectFromCurrentState,
  type CreateProjectOptions,
} from './default-project.js';
import { BUILTIN_MATERIAL_ASSET_IDS } from './ids.js';
import {
  migrateLegacyMaterialDefinition,
  migrateMeadowGraphToV40,
} from './legacy-conversion.js';
import type { ProjectDocument } from './types.js';

export const SHOWCASE_MATERIAL_STORAGE_KEY = 'painterly-shader:showcase-materials:v1';
export const LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY = 'terrain-lab:showcase-materials:v1';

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

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function migrateShowcaseMaterials(
  project: ProjectDocument,
  candidate: unknown,
): boolean {
  const state = record(candidate);
  const materials = state?.version === 1 ? record(state.materials) : null;
  if (!materials) return false;

  const legacyGlossy = migrateLegacyMaterialDefinition(materials['painterly-specular']);
  const legacyDiffuse = migrateLegacyMaterialDefinition(materials['matte-pbr']);
  if (!legacyGlossy || !legacyDiffuse) return false;
  if (legacyGlossy.name === 'Painterly specular') legacyGlossy.name = 'IBR Glossy';
  if (legacyDiffuse.name === 'Matte PBR') legacyDiffuse.name = 'IBR Diffuse';

  const glossyId = BUILTIN_MATERIAL_ASSET_IDS.ibrGlossy;
  const diffuseId = BUILTIN_MATERIAL_ASSET_IDS.ibrDiffuse;
  project.materials.assets[glossyId] = {
    id: glossyId,
    name: legacyGlossy.name,
    graph: createMaterialGraph(legacyGlossy),
  };
  project.materials.assets[diffuseId] = {
    id: diffuseId,
    name: legacyDiffuse.name,
    graph: createMaterialGraph(legacyDiffuse),
  };
  return true;
}

export function importLegacyProjectState(
  sources: LegacyProjectSources,
  options: CreateProjectOptions = {},
): LegacyProjectImportResult {
  const issues: string[] = [];
  const defaultedDomains: LegacyProjectDomain[] = [];
  const graph = validateGraph(migrateMeadowGraphToV40(sources.graph));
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

  const project = createProjectFromCurrentState(
    {
      graph: graph ?? createDefaultGraph(),
      environment: environment
        ? {
            ...environment,
            sound: { ...environment.sound, enabled: false },
          }
        : createDefaultEnvironment(),
      worldEditor: worldEditor ?? createDefaultWorldEditorState(),
    },
    options,
  );
  if (!migrateShowcaseMaterials(project, sources.showcaseMaterials)) {
    defaultedDomains.push('showcaseMaterials');
    issues.push(
      'Legacy object materials were missing or invalid; IBR defaults were used.',
    );
  }

  return { project, defaultedDomains, issues };
}

const STORAGE_KEYS: Record<LegacyProjectDomain, readonly string[]> = {
  graph: [GRAPH_STORAGE_KEY, PREVIOUS_GRAPH_STORAGE_KEY, LEGACY_GRAPH_STORAGE_KEY],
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
    const key = STORAGE_KEYS[domain].find((candidate) => storage.getItem(candidate) !== null);
    if (!key) continue;
    const raw = storage.getItem(key)!;
    sourceKeys[domain] = key;
    try {
      sources[domain] = JSON.parse(raw) as unknown;
    } catch {
      readIssues.push(`${domain} storage at ${key} is not valid JSON.`);
    }
  }

  const result = importLegacyProjectState(sources, options);
  return {
    ...result,
    issues: [...readIssues, ...result.issues],
    sourceKeys,
  };
}
