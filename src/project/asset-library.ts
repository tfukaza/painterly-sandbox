import {
  createAssetFolderId,
  createMaterialAssetId,
  createModelAssetId,
  createScatterAssetId,
  createTextureAssetId,
  type AssetFolderId,
  type MaterialAssetId,
  type ModelAssetId,
  type ProjectAssetId,
  type ScatterAssetId,
  type TextureAssetId,
} from './ids.js';
import type { ProjectAssetLibraryV1, ProjectDocument } from './types.js';

export type AssetLibraryItemReference =
  | { kind: 'asset'; id: ProjectAssetId }
  | { kind: 'folder'; id: AssetFolderId };

export interface AssetLibraryIdFactories {
  folder: () => AssetFolderId;
  model: () => ModelAssetId;
  material: () => MaterialAssetId;
  texture: () => TextureAssetId;
  scatter: () => ScatterAssetId;
}

const DEFAULT_ASSET_LIBRARY_ID_FACTORIES: AssetLibraryIdFactories = {
  folder: createAssetFolderId,
  model: createModelAssetId,
  material: createMaterialAssetId,
  texture: createTextureAssetId,
  scatter: createScatterAssetId,
};

export function allProjectAssetIds(project: ProjectDocument): Set<ProjectAssetId> {
  return new Set([
    ...Object.keys(project.models.assets),
    ...Object.keys(project.materials.assets),
    ...Object.keys(project.textures.assets),
    ...Object.keys(project.scatter.assets),
  ] as ProjectAssetId[]);
}

export function assetFolderId(
  library: ProjectAssetLibraryV1,
  assetId: ProjectAssetId,
): AssetFolderId | null {
  return library.assetFolders[assetId] ?? null;
}

export function assetFolderAncestors(
  library: ProjectAssetLibraryV1,
  id: AssetFolderId,
): ProjectAssetLibraryV1['folders'][string][] {
  const ancestors: ProjectAssetLibraryV1['folders'][string][] = [];
  const visited = new Set<AssetFolderId>();
  let currentId: AssetFolderId | null = id;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder: ProjectAssetLibraryV1['folders'][string] | undefined = library.folders[currentId];
    if (!folder) break;
    ancestors.unshift(folder);
    currentId = folder.parentId;
  }
  return ancestors;
}

function siblingNames(
  library: ProjectAssetLibraryV1,
  parentId: AssetFolderId | null,
  excluding?: AssetFolderId,
): string[] {
  return Object.values(library.folders)
    .filter((folder) => folder.parentId === parentId && folder.id !== excluding)
    .map((folder) => folder.name);
}

export function uniqueFolderName(requested: string, existing: readonly string[]): string {
  const base = requested.trim() || 'New folder';
  const occupied = new Set(existing.map((name) => name.toLocaleLowerCase()));
  if (!occupied.has(base.toLocaleLowerCase())) return base;
  let suffix = 2;
  while (occupied.has(`${base} ${suffix}`.toLocaleLowerCase())) suffix++;
  return `${base} ${suffix}`;
}

export function createAssetFolder(
  library: ProjectAssetLibraryV1,
  requestedName: string,
  parentId: AssetFolderId | null,
  idFactory: () => AssetFolderId = createAssetFolderId,
): AssetFolderId | null {
  if (parentId && !library.folders[parentId]) return null;
  const id = idFactory();
  const siblings = Object.values(library.folders).filter(
    (folder) => folder.parentId === parentId,
  );
  library.folders[id] = {
    id,
    name: uniqueFolderName(requestedName, siblingNames(library, parentId)),
    parentId,
    order: siblings.length,
  };
  return id;
}

export function renameAssetFolder(
  library: ProjectAssetLibraryV1,
  id: AssetFolderId,
  requestedName: string,
): boolean {
  const folder = library.folders[id];
  if (!folder || !requestedName.trim()) return false;
  folder.name = uniqueFolderName(
    requestedName,
    siblingNames(library, folder.parentId, id),
  );
  return true;
}

export function assetFolderIsEmpty(
  library: ProjectAssetLibraryV1,
  id: AssetFolderId,
): boolean {
  return !Object.values(library.folders).some((folder) => folder.parentId === id) &&
    !Object.values(library.assetFolders).includes(id);
}

export function deleteEmptyAssetFolder(
  library: ProjectAssetLibraryV1,
  id: AssetFolderId,
): boolean {
  if (!library.folders[id] || !assetFolderIsEmpty(library, id)) return false;
  delete library.folders[id];
  return true;
}

export function moveAssetToFolder(
  library: ProjectAssetLibraryV1,
  assetId: ProjectAssetId,
  folderId: AssetFolderId | null,
): boolean {
  if (folderId && !library.folders[folderId]) return false;
  if (folderId === null) delete library.assetFolders[assetId];
  else library.assetFolders[assetId] = folderId;
  return true;
}

export function moveAssetFolder(
  library: ProjectAssetLibraryV1,
  id: AssetFolderId,
  parentId: AssetFolderId | null,
): boolean {
  const folder = library.folders[id];
  if (!folder || id === parentId || (parentId && !library.folders[parentId])) return false;

  let ancestorId = parentId;
  const visited = new Set<AssetFolderId>();
  while (ancestorId && !visited.has(ancestorId)) {
    if (ancestorId === id) return false;
    visited.add(ancestorId);
    ancestorId = library.folders[ancestorId]?.parentId ?? null;
  }

  if (folder.parentId === parentId) return true;
  folder.parentId = parentId;
  folder.order = Object.values(library.folders).filter(
    (candidate) => candidate.parentId === parentId && candidate.id !== id,
  ).length;
  folder.name = uniqueFolderName(folder.name, siblingNames(library, parentId, id));
  return true;
}

function folderContains(
  library: ProjectAssetLibraryV1,
  ancestorId: AssetFolderId,
  candidateId: AssetFolderId | null,
): boolean {
  const visited = new Set<AssetFolderId>();
  let currentId = candidateId;
  while (currentId && !visited.has(currentId)) {
    if (currentId === ancestorId) return true;
    visited.add(currentId);
    currentId = library.folders[currentId]?.parentId ?? null;
  }
  return false;
}

/**
 * Removes duplicate targets and descendants already covered by a selected folder.
 * This keeps batch move/copy operations deterministic when a search exposes both.
 */
export function normalizeAssetLibrarySelection(
  library: ProjectAssetLibraryV1,
  items: readonly AssetLibraryItemReference[],
): AssetLibraryItemReference[] {
  const unique = items.filter((item, index) =>
    items.findIndex((candidate) => candidate.kind === item.kind && candidate.id === item.id) === index,
  );
  const selectedFolders = unique
    .filter((item): item is Extract<AssetLibraryItemReference, { kind: 'folder' }> => item.kind === 'folder')
    .map((item) => item.id);

  return unique.filter((item) => {
    if (item.kind === 'folder') {
      const parentId = library.folders[item.id]?.parentId ?? null;
      return !selectedFolders.some((folderId) =>
        folderId !== item.id && folderContains(library, folderId, parentId),
      );
    }
    const parentId = assetFolderId(library, item.id);
    return !selectedFolders.some((folderId) => folderContains(library, folderId, parentId));
  });
}

export function moveAssetLibraryItems(
  library: ProjectAssetLibraryV1,
  items: readonly AssetLibraryItemReference[],
  destinationId: AssetFolderId | null,
): boolean {
  if (destinationId && !library.folders[destinationId]) return false;
  const normalized = normalizeAssetLibrarySelection(library, items);
  if (!normalized.length) return false;

  for (const item of normalized) {
    if (item.kind === 'folder') {
      if (!library.folders[item.id] || item.id === destinationId) return false;
      if (destinationId && folderContains(library, item.id, destinationId)) return false;
    }
  }

  for (const item of normalized) {
    if (item.kind === 'folder') moveAssetFolder(library, item.id, destinationId);
    else moveAssetToFolder(library, item.id, destinationId);
  }
  return true;
}

function uniqueAssetName(requested: string, existing: readonly string[]): string {
  const base = requested.trim() || 'Untitled asset';
  const occupied = new Set(existing.map((name) => name.toLocaleLowerCase()));
  if (!occupied.has(base.toLocaleLowerCase())) return base;
  let suffix = 2;
  while (occupied.has(`${base} ${suffix}`.toLocaleLowerCase())) suffix++;
  return `${base} ${suffix}`;
}

function duplicateAsset(
  project: ProjectDocument,
  sourceId: ProjectAssetId,
  destinationId: AssetFolderId | null,
  factories: AssetLibraryIdFactories,
): ProjectAssetId | null {
  const model = project.models.assets[sourceId];
  if (model) {
    const id = factories.model();
    project.models.assets[id] = {
      ...structuredClone(model),
      id,
      name: uniqueAssetName(`${model.name} copy`, Object.values(project.models.assets).map((asset) => asset.name)),
    };
    moveAssetToFolder(project.assetLibrary, id, destinationId);
    return id;
  }
  const material = project.materials.assets[sourceId];
  if (material) {
    const id = factories.material();
    project.materials.assets[id] = {
      ...structuredClone(material),
      id,
      name: uniqueAssetName(`${material.name} copy`, Object.values(project.materials.assets).map((asset) => asset.name)),
    };
    moveAssetToFolder(project.assetLibrary, id, destinationId);
    return id;
  }
  const texture = project.textures.assets[sourceId];
  if (texture) {
    const id = factories.texture();
    project.textures.assets[id] = {
      ...structuredClone(texture),
      id,
      name: uniqueAssetName(`${texture.name} copy`, Object.values(project.textures.assets).map((asset) => asset.name)),
    };
    moveAssetToFolder(project.assetLibrary, id, destinationId);
    return id;
  }
  const scatter = project.scatter.assets[sourceId];
  if (scatter) {
    const id = factories.scatter();
    project.scatter.assets[id] = {
      ...structuredClone(scatter),
      id,
      name: uniqueAssetName(`${scatter.name} copy`, Object.values(project.scatter.assets).map((asset) => asset.name)),
    };
    moveAssetToFolder(project.assetLibrary, id, destinationId);
    return id;
  }
  return null;
}

export function duplicateAssetLibraryItems(
  project: ProjectDocument,
  items: readonly AssetLibraryItemReference[],
  destinationId: AssetFolderId | null,
  factories: AssetLibraryIdFactories = DEFAULT_ASSET_LIBRARY_ID_FACTORIES,
): AssetLibraryItemReference[] {
  if (destinationId && !project.assetLibrary.folders[destinationId]) return [];
  const normalized = normalizeAssetLibrarySelection(project.assetLibrary, items);
  const created: AssetLibraryItemReference[] = [];

  const duplicateFolder = (
    sourceId: AssetFolderId,
    parentId: AssetFolderId | null,
    copyRoot: boolean,
  ): AssetFolderId | null => {
    const source = project.assetLibrary.folders[sourceId];
    if (!source) return null;
    const requestedName = copyRoot ? `${source.name} copy` : source.name;
    const id = createAssetFolder(project.assetLibrary, requestedName, parentId, factories.folder);
    if (!id) return null;

    const directAssets = Object.entries(project.assetLibrary.assetFolders)
      .filter(([, folderId]) => folderId === sourceId)
      .map(([assetId]) => assetId as ProjectAssetId);
    for (const assetId of directAssets) duplicateAsset(project, assetId, id, factories);

    const children = Object.values(project.assetLibrary.folders)
      .filter((folder) => folder.parentId === sourceId && folder.id !== id)
      .sort((left, right) => left.order - right.order || left.name.localeCompare(right.name));
    for (const child of children) duplicateFolder(child.id, id, false);
    return id;
  };

  for (const item of normalized) {
    if (item.kind === 'folder') {
      const id = duplicateFolder(item.id, destinationId, true);
      if (id) created.push({ kind: 'folder', id });
    } else {
      const id = duplicateAsset(project, item.id, destinationId, factories);
      if (id) created.push({ kind: 'asset', id });
    }
  }
  return created;
}

export function orderedAssetFolders(
  library: ProjectAssetLibraryV1,
): Array<ProjectAssetLibraryV1['folders'][string] & { depth: number }> {
  const ordered: Array<ProjectAssetLibraryV1['folders'][string] & { depth: number }> = [];
  const visit = (parentId: AssetFolderId | null, depth: number): void => {
    const children = Object.values(library.folders)
      .filter((folder) => folder.parentId === parentId)
      .sort((left, right) => left.order - right.order || left.name.localeCompare(right.name));
    for (const child of children) {
      ordered.push({ ...child, depth });
      visit(child.id, depth + 1);
    }
  };
  visit(null, 0);
  return ordered;
}
