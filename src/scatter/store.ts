import { createScatterAssetId, type ScatterAssetId } from '../project/ids.js';
import { projectChange } from '../project/change.js';
import { currentProject, mutateProjectSlice } from '../project/store.js';
import type { ProjectScatterV1 } from '../project/types.js';
import { createDefaultGraph } from '../ui/graph/default-graph.js';

function mutateScatter(label: string, mutate: (scatter: ProjectScatterV1) => void): boolean {
  return mutateProjectSlice({
    label,
    change: projectChange('scatter', 'rebuild'),
    select: (project) => project.scatter,
    replace: (project, scatter) => { project.scatter = scatter; },
    mutate,
  });
}

export function setActiveScatterAsset(id: ScatterAssetId): boolean {
  if (!currentProject().scatter.assets[id]) return false;
  return mutateScatter('Open scatter asset', (scatter) => { scatter.activeAssetId = id; });
}

export function createScatterAsset(name = 'New scatter'): ScatterAssetId {
  const id = createScatterAssetId();
  mutateScatter('Create scatter asset', (scatter) => {
    scatter.assets[id] = { id, name, graph: createDefaultGraph() };
    scatter.activeAssetId = id;
  });
  return id;
}

export function duplicateScatterAsset(sourceId: ScatterAssetId): ScatterAssetId | null {
  const source = currentProject().scatter.assets[sourceId];
  if (!source) return null;
  const id = createScatterAssetId();
  mutateScatter('Duplicate scatter asset', (scatter) => {
    scatter.assets[id] = { ...structuredClone(source), id, name: `${source.name} copy` };
    scatter.activeAssetId = id;
  });
  return id;
}

export function renameScatterAsset(id: ScatterAssetId, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  mutateScatter('Rename scatter asset', (scatter) => {
    if (scatter.assets[id]) scatter.assets[id]!.name = trimmed;
  });
}

export function deleteScatterAsset(id: ScatterAssetId): boolean {
  const scatter = currentProject().scatter;
  if (!scatter.assets[id] || Object.keys(scatter.assets).length <= 1) return false;
  return mutateScatter('Delete scatter asset', (next) => {
    delete next.assets[id];
    if (next.activeAssetId === id)
      next.activeAssetId = Object.values(next.assets)[0]!.id;
  });
}
