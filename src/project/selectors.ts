import type { MeadowEnvironmentConfig } from '../ui/environment/types.js';
import type { MeadowGraphDoc } from '../ui/graph/types.js';
import type { ProjectDocument } from './types.js';

export function selectActiveGraph(project: ProjectDocument): MeadowGraphDoc {
  const asset = project.scatter.assets[project.scatter.activeAssetId];
  if (!asset) throw new Error('The active scatter asset is missing.');
  return asset.graph;
}

export function replaceActiveGraph(
  project: ProjectDocument,
  graph: MeadowGraphDoc,
): void {
  const asset = project.scatter.assets[project.scatter.activeAssetId];
  if (!asset) throw new Error('The active scatter asset is missing.');
  asset.graph = graph;
}

export function selectProjectEnvironment(
  project: ProjectDocument,
): MeadowEnvironmentConfig {
  return project.environment.config;
}

export function replaceProjectEnvironment(
  project: ProjectDocument,
  environment: MeadowEnvironmentConfig,
): void {
  project.environment.config = environment;
}
