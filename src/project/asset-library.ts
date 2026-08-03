import {
  createAssetFolderId,
  type AssetFolderId,
  type ProjectAssetId,
} from './ids.js';
import type { ProjectAssetLibraryV1, ProjectDocument } from './types.js';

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
