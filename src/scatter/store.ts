import { createScatterAssetId, type AssetFolderId, type ScatterAssetId } from '../project/ids.js';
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
  return mutateScatter('Use particle system in scene', (scatter) => { scatter.activeAssetId = id; });
}

export function createScatterAsset(
  name = 'New particle system',
  folderId: AssetFolderId | null = null,
): ScatterAssetId {
  const id = createScatterAssetId();
  mutateProjectSlice({
    label: 'Create particle system',
    change: projectChange(['scatter', 'assetLibrary'], 'rebuild'),
    select: (project) => ({ scatter: project.scatter, assetLibrary: project.assetLibrary }),
    replace: (project, slice) => {
      project.scatter = slice.scatter;
      project.assetLibrary = slice.assetLibrary;
    },
    mutate: (slice) => {
      slice.scatter.assets[id] = { id, name, graph: createDefaultGraph() };
      if (folderId && slice.assetLibrary.folders[folderId])
        slice.assetLibrary.assetFolders[id] = folderId;
    },
  });
  return id;
}

export function duplicateScatterAsset(sourceId: ScatterAssetId): ScatterAssetId | null {
  const source = currentProject().scatter.assets[sourceId];
  if (!source) return null;
  const id = createScatterAssetId();
  mutateProjectSlice({
    label: 'Duplicate particle system',
    change: projectChange(['scatter', 'assetLibrary'], 'rebuild'),
    select: (project) => ({ scatter: project.scatter, assetLibrary: project.assetLibrary }),
    replace: (project, slice) => {
      project.scatter = slice.scatter;
      project.assetLibrary = slice.assetLibrary;
    },
    mutate: (slice) => {
      slice.scatter.assets[id] = { ...structuredClone(source), id, name: `${source.name} copy` };
      const folderId = slice.assetLibrary.assetFolders[sourceId];
      if (folderId) slice.assetLibrary.assetFolders[id] = folderId;
    },
  });
  return id;
}

export function renameScatterAsset(id: ScatterAssetId, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  mutateScatter('Rename particle system', (scatter) => {
    if (scatter.assets[id]) scatter.assets[id]!.name = trimmed;
  });
}

export function deleteScatterAsset(id: ScatterAssetId): boolean {
  const scatter = currentProject().scatter;
  if (!scatter.assets[id] || Object.keys(scatter.assets).length <= 1) return false;
  return mutateProjectSlice({
    label: 'Delete particle system',
    change: projectChange(['scatter', 'assetLibrary'], 'rebuild'),
    select: (project) => ({ scatter: project.scatter, assetLibrary: project.assetLibrary }),
    replace: (project, slice) => {
      project.scatter = slice.scatter;
      project.assetLibrary = slice.assetLibrary;
    },
    mutate: (slice) => {
      delete slice.scatter.assets[id];
      delete slice.assetLibrary.assetFolders[id];
      if (slice.scatter.activeAssetId === id)
        slice.scatter.activeAssetId = Object.values(slice.scatter.assets)[0]!.id;
    },
  });
}
