<script lang="ts">
import { onMount } from 'svelte';
import type {
  AssetFolderId,
  MaterialAssetId,
  ModelAssetId,
  ProjectAssetId,
  ScatterAssetId,
  TextureAssetId,
} from '../project/ids.js';
import type {
  BuiltinPrimitiveMeshKind,
  ProjectAssetLibraryV1,
  ProjectMaterialsV1,
  ProjectModelsV1,
  ProjectSceneV1,
  ProjectScatterV1,
  ProjectTexturesV1,
} from '../project/types.js';
import {
  assetFolderAncestors,
  assetFolderId,
  assetFolderIsEmpty,
  orderedAssetFolders,
  type AssetLibraryItemReference,
} from '../project/asset-library.js';
import type { ProjectAssetReferenceIndex } from '../project/references.js';
import { BUILTIN_MESH_DESCRIPTORS } from '../project/builtin-meshes.js';
import { IBR_SURFACE_DESCRIPTORS } from '../materials/ibr/presets.js';
import { IBR_SURFACE_KINDS, type IbrSurfaceKind } from '../materials/ibr/types.js';
import Icon, { type IconName } from './Icon.svelte';
import {
  projectAssetIdFromDragPayload,
  readProjectAssetDrag,
  writeProjectAssetDrag,
  type ProjectAssetDragPayload,
} from './assets/drag.js';

type AssetCategory = 'all' | 'models' | 'materials' | 'textures' | 'particles' | 'builtins';
type AssetScope = AssetCategory | AssetFolderId;
type AddPanel = 'root' | 'material' | 'mesh';
type ContextPanel = 'actions' | 'move';
type AssetContextTarget =
  | { kind: 'model'; id: ModelAssetId; name: string }
  | { kind: 'material'; id: MaterialAssetId; name: string }
  | { kind: 'texture'; id: TextureAssetId; name: string }
  | { kind: 'particles'; id: ScatterAssetId; name: string }
  | { kind: 'builtin'; id: BuiltinPrimitiveMeshKind; name: string };
type RenameTarget = Exclude<AssetContextTarget, { kind: 'builtin' }>;
type FolderTarget = { kind: 'folder'; id: AssetFolderId; name: string };
type BrowserItem = AssetContextTarget | FolderTarget;
type PersistentBrowserItem = RenameTarget | FolderTarget;
type AssetViewMode = 'grid' | 'list';

export let scene: ProjectSceneV1;
export let models: ProjectModelsV1;
export let materials: ProjectMaterialsV1;
export let textures: ProjectTexturesV1;
export let scatter: ProjectScatterV1;
export let assetLibrary: ProjectAssetLibraryV1;
export let assetReferences: ProjectAssetReferenceIndex;
export let collapsed = false;
export let height = 232;
export let onCollapsed: (collapsed: boolean) => void;
export let onHeight: (height: number) => void;
export let onImportAssets: (files: readonly File[], folderId: AssetFolderId | null) => void | Promise<void>;
export let onAddModel: (assetId: ModelAssetId) => void;
export let onQuickAddModel: (assetId: ModelAssetId) => void;
export let onAddBuiltinMesh: (kind: BuiltinPrimitiveMeshKind) => void;
export let onQuickAddBuiltinMesh: (kind: BuiltinPrimitiveMeshKind) => void;
export let onAddTerrain: () => void;
export let onDeleteModel: (assetId: ModelAssetId) => void;
export let onRenameModel: (assetId: ModelAssetId, name: string) => void;
export let onCreateMaterial: (kind: IbrSurfaceKind, folderId: AssetFolderId | null) => void;
export let onOpenMaterial: (assetId: MaterialAssetId) => void;
export let onDuplicateMaterial: (assetId: MaterialAssetId) => void;
export let onRenameMaterial: (assetId: MaterialAssetId, name: string) => void;
export let onDeleteMaterial: (assetId: MaterialAssetId) => void;
export let onRenameTexture: (assetId: TextureAssetId, name: string) => void;
export let onDeleteTexture: (assetId: TextureAssetId) => void;
export let onCreateParticles: (folderId: AssetFolderId | null) => void;
export let onOpenParticles: (assetId: ScatterAssetId) => void;
export let onActivateParticles: (assetId: ScatterAssetId) => void;
export let onDuplicateParticles: (assetId: ScatterAssetId) => void;
export let onRenameParticles: (assetId: ScatterAssetId, name: string) => void;
export let onDeleteParticles: (assetId: ScatterAssetId) => void;
export let onCreateFolder: (name: string, parentId: AssetFolderId | null) => AssetFolderId | null;
export let onRenameFolder: (id: AssetFolderId, name: string) => void;
export let onMoveAsset: (assetId: ProjectAssetId, folderId: AssetFolderId | null) => void;
export let onMoveFolder: (id: AssetFolderId, parentId: AssetFolderId | null) => void;
export let onMoveItems: (items: readonly AssetLibraryItemReference[], folderId: AssetFolderId | null) => void;
export let onDuplicateItems: (items: readonly AssetLibraryItemReference[], folderId: AssetFolderId | null) => void;
export let onDeleteItems: (items: readonly AssetLibraryItemReference[]) => void;

let scope: AssetScope = 'all';
let query = '';
let selectedItems: BrowserItem[] = [];
let selectionAnchorKey = '';
let assetBrowserDock: HTMLElement;
let assetCanvas: HTMLElement;
let draggedPayload: ProjectAssetDragPayload | null = null;
let draggedItems: AssetLibraryItemReference[] = [];
let dropFolderId: AssetFolderId | 'root' | null = null;
let addMenuOpen = false;
let addPanel: AddPanel = 'root';
let addButton: HTMLButtonElement;
let addMenuPosition = { x: 0, y: 0 };
let contextTarget: AssetContextTarget | null = null;
let contextPanel: ContextPanel = 'actions';
let contextMenuPosition = { x: 0, y: 0 };
let folderContextId: AssetFolderId | null = null;
let folderContextPanel: ContextPanel = 'actions';
let folderMenuPosition = { x: 0, y: 0 };
let folderDialogMode: 'create' | 'rename' | null = null;
let folderDialogId: AssetFolderId | null = null;
let folderDraft = '';
let folderInput: HTMLInputElement;
let inlineRenameTarget: PersistentBrowserItem | null = null;
let inlineRenameDraft = '';
let inlineRenameInput: HTMLInputElement;
let clipboard: { mode: 'cut' | 'copy'; items: AssetLibraryItemReference[] } | null = null;
let viewMode: AssetViewMode = 'grid';

const ASSET_VIEW_STORAGE_KEY = 'painterly-sandbox:asset-browser-view:v1';

const categories: { id: AssetCategory; label: string; icon: IconName }[] = [
  { id: 'all', label: 'All assets', icon: 'folder-open' },
  { id: 'builtins', label: 'Built-in', icon: 'box' },
  { id: 'models', label: 'Models', icon: 'box' },
  { id: 'materials', label: 'Materials', icon: 'material' },
  { id: 'textures', label: 'Textures', icon: 'image' },
  { id: 'particles', label: 'Particles', icon: 'particles' },
];

const primitiveKinds = Object.keys(BUILTIN_MESH_DESCRIPTORS) as BuiltinPrimitiveMeshKind[];

$: normalizedQuery = query.trim().toLocaleLowerCase();
$: activeFolderId = typeof scope === 'string' && scope.startsWith('asset-folder:')
  ? scope as AssetFolderId
  : null;
$: folders = orderedAssetFolders(assetLibrary);
$: breadcrumbs = activeFolderId ? assetFolderAncestors(assetLibrary, activeFolderId) : [];
$: visibleFolders = folders.filter((folder) =>
  (scope === 'all' ? folder.parentId === null : activeFolderId ? folder.parentId === activeFolderId : false) &&
  folder.name.toLocaleLowerCase().includes(normalizedQuery),
);
$: modelAssets = Object.values(models.assets)
  .filter((asset) => assetVisible('models', asset.id, asset.name, scope, activeFolderId, normalizedQuery, assetLibrary))
  .sort((a, b) => a.name.localeCompare(b.name));
$: materialAssets = Object.values(materials.assets)
  .filter((asset) => assetVisible('materials', asset.id, asset.name, scope, activeFolderId, normalizedQuery, assetLibrary))
  .sort((a, b) => a.name.localeCompare(b.name));
$: textureAssets = Object.values(textures.assets)
  .filter((asset) => assetVisible('textures', asset.id, asset.name, scope, activeFolderId, normalizedQuery, assetLibrary))
  .sort((a, b) => a.name.localeCompare(b.name));
$: particleAssets = Object.values(scatter.assets)
  .filter((asset) => assetVisible('particles', asset.id, asset.name, scope, activeFolderId, normalizedQuery, assetLibrary))
  .sort((a, b) => a.name.localeCompare(b.name));
$: builtinMeshes = primitiveKinds.filter((kind) =>
  (scope === 'all' || scope === 'models' || scope === 'builtins') &&
  BUILTIN_MESH_DESCRIPTORS[kind].name.toLocaleLowerCase().includes(normalizedQuery),
);
$: visibleItems = [
  ...visibleFolders.map((folder): BrowserItem => ({ kind: 'folder', id: folder.id, name: folder.name })),
  ...builtinMeshes.map((kind): BrowserItem => ({ kind: 'builtin', id: kind, name: BUILTIN_MESH_DESCRIPTORS[kind].name })),
  ...modelAssets.map((asset): BrowserItem => ({ kind: 'model', id: asset.id, name: asset.name })),
  ...materialAssets.map((asset): BrowserItem => ({ kind: 'material', id: asset.id, name: asset.name })),
  ...textureAssets.map((asset): BrowserItem => ({ kind: 'texture', id: asset.id, name: asset.name })),
  ...particleAssets.map((asset): BrowserItem => ({ kind: 'particles', id: asset.id, name: asset.name })),
];
$: resultCount = visibleFolders.length + modelAssets.length + materialAssets.length +
  textureAssets.length + particleAssets.length + builtinMeshes.length;
$: scopeLabel = activeFolderId
  ? assetLibrary.folders[activeFolderId]?.name ?? 'Folder'
  : categories.find((item) => item.id === scope)?.label ?? 'Assets';
$: selectedKeySet = new Set(selectedItems.map(itemKey));
$: primarySelection = selectedItems.at(-1) ?? null;
$: selectedTarget = primarySelection && primarySelection.kind !== 'folder'
  ? primarySelection as AssetContextTarget
  : null;
$: selectedFolderId = primarySelection?.kind === 'folder' ? primarySelection.id : null;
$: persistentSelection = selectedItems
  .map(itemReference)
  .filter((item): item is AssetLibraryItemReference => item !== null);
$: clipboardCutKeys = new Set(
  clipboard?.mode === 'cut' ? clipboard.items.map(referenceKey) : [],
);

onMount(() => {
  try {
    const stored = localStorage.getItem(ASSET_VIEW_STORAGE_KEY);
    if (stored === 'grid' || stored === 'list') viewMode = stored;
  } catch {
    // Workspace preferences are optional when storage is unavailable.
  }
});

function assetVisible(
  category: Exclude<AssetCategory, 'all' | 'builtins'>,
  id: ProjectAssetId,
  name: string,
  currentScope: AssetScope,
  currentFolderId: AssetFolderId | null,
  currentQuery: string,
  library: ProjectAssetLibraryV1,
): boolean {
  if (!name.toLocaleLowerCase().includes(currentQuery)) return false;
  if (currentFolderId) return assetFolderId(library, id) === currentFolderId;
  if (currentScope === 'all') return true;
  return currentScope === category;
}

function countFor(id: AssetCategory): number {
  if (id === 'models') return Object.keys(models.assets).length + primitiveKinds.length;
  if (id === 'materials') return Object.keys(materials.assets).length;
  if (id === 'textures') return Object.keys(textures.assets).length;
  if (id === 'particles') return Object.keys(scatter.assets).length;
  if (id === 'builtins') return primitiveKinds.length;
  return Object.keys(models.assets).length + Object.keys(materials.assets).length +
    Object.keys(textures.assets).length + Object.keys(scatter.assets).length + primitiveKinds.length;
}

function folderCount(id: AssetFolderId): number {
  return Object.values(assetLibrary.assetFolders).filter((folderId) => folderId === id).length +
    Object.values(assetLibrary.folders).filter((folder) => folder.parentId === id).length;
}

function modelUsageCount(id: ModelAssetId): number {
  return assetReferences.models[id]?.length ?? 0;
}

function builtinUsageCount(kind: BuiltinPrimitiveMeshKind): number {
  return Object.values(scene.objects).filter((object) => object.source.kind === 'builtin' && object.source.builtin === kind).length;
}

function materialUsageCount(id: MaterialAssetId): number {
  return assetReferences.materials[id]?.length ?? 0;
}

function textureUsageCount(id: TextureAssetId): number {
  return assetReferences.textures[id]?.length ?? 0;
}

function particleUsageCount(id: ScatterAssetId): number {
  return assetReferences.scatter[id]?.length ?? 0;
}

function materialSurfaceLabel(asset: ProjectMaterialsV1['assets'][string]): string {
  const output = asset.graph.nodes.find((node) => node.kind === 'surface-output');
  return output?.kind === 'surface-output'
    ? IBR_SURFACE_DESCRIPTORS[output.surface].shortLabel
    : 'IBR';
}

function selectScope(next: AssetScope): void {
  scope = next;
  clearSelection();
  window.setTimeout(() => {
    if (assetCanvas) {
      assetCanvas.scrollTop = 0;
      assetCanvas.scrollLeft = 0;
    }
  });
}

function itemKey(item: BrowserItem): string {
  return `${item.kind}:${item.id}`;
}

function itemReference(item: BrowserItem): AssetLibraryItemReference | null {
  if (item.kind === 'builtin') return null;
  if (item.kind === 'folder') return { kind: 'folder', id: item.id };
  return { kind: 'asset', id: item.id as ProjectAssetId };
}

function referenceKey(item: AssetLibraryItemReference): string {
  if (item.kind === 'folder') return `folder:${item.id}`;
  const kind = item.id.startsWith('scatter:') ? 'particles' : item.id.slice(0, item.id.indexOf(':'));
  return `${kind}:${item.id}`;
}

function clearSelection(): void {
  selectedItems = [];
  selectionAnchorKey = '';
}

function selectItem(target: BrowserItem, event?: MouseEvent): void {
  const key = itemKey(target);
  const toggle = Boolean(event?.metaKey || event?.ctrlKey);
  if (event?.shiftKey && selectionAnchorKey) {
    const anchorIndex = visibleItems.findIndex((item) => itemKey(item) === selectionAnchorKey);
    const targetIndex = visibleItems.findIndex((item) => itemKey(item) === key);
    if (anchorIndex >= 0 && targetIndex >= 0) {
      const [start, end] = anchorIndex <= targetIndex
        ? [anchorIndex, targetIndex]
        : [targetIndex, anchorIndex];
      const range = visibleItems.slice(start, end + 1);
      if (toggle) {
        const selected = new Map(selectedItems.map((item) => [itemKey(item), item]));
        for (const item of range) selected.set(itemKey(item), item);
        selectedItems = [...selected.values()];
      } else selectedItems = range;
      return;
    }
  }

  if (toggle) {
    const alreadySelected = selectedItems.some((item) => itemKey(item) === key);
    selectedItems = alreadySelected
      ? selectedItems.filter((item) => itemKey(item) !== key)
      : [...selectedItems, target];
  } else selectedItems = [target];
  selectionAnchorKey = key;
}

function selectAsset(target: AssetContextTarget, event?: MouseEvent): void {
  selectItem(target, event);
}

function selectFolder(id: AssetFolderId, event?: MouseEvent): void {
  selectItem({ kind: 'folder', id, name: assetLibrary.folders[id]?.name ?? 'Folder' }, event);
}

function isSelected(item: BrowserItem): boolean {
  return selectedKeySet.has(itemKey(item));
}

function setViewMode(next: AssetViewMode): void {
  viewMode = next;
  try {
    localStorage.setItem(ASSET_VIEW_STORAGE_KEY, next);
  } catch {
    // The toggle still works for this session when storage is unavailable.
  }
}

function toggleAddMenu(): void {
  if (addMenuOpen) {
    addMenuOpen = false;
    return;
  }
  const bounds = addButton.getBoundingClientRect();
  addMenuPosition = {
    x: Math.max(8, Math.min(bounds.left, window.innerWidth - 286)),
    y: Math.max(8, bounds.top - 280),
  };
  addPanel = 'root';
  addMenuOpen = true;
  contextTarget = null;
  folderContextId = null;
}

function importSelectedFiles(event: Event): void {
  const input = event.currentTarget as HTMLInputElement;
  const files = [...(input.files ?? [])];
  if (files.length) void onImportAssets(files, activeFolderId);
  input.value = '';
}

function createMaterial(kind: IbrSurfaceKind): void {
  addMenuOpen = false;
  onCreateMaterial(kind, activeFolderId);
}

function createParticles(): void {
  addMenuOpen = false;
  onCreateParticles(activeFolderId);
}

function openFolderDialog(mode: 'create' | 'rename', id: AssetFolderId | null = null): void {
  addMenuOpen = false;
  folderContextId = null;
  folderDialogMode = mode;
  folderDialogId = id;
  folderDraft = mode === 'rename' && id ? assetLibrary.folders[id]?.name ?? '' : 'New folder';
  window.setTimeout(() => {
    folderInput?.focus();
    folderInput?.select();
  });
}

function submitFolderDialog(): void {
  const name = folderDraft.trim();
  if (!name) return;
  if (folderDialogMode === 'create') {
    const id = onCreateFolder(name, activeFolderId);
    if (id) selectScope(id);
  } else if (folderDialogId) {
    onRenameFolder(folderDialogId, name);
  }
  folderDialogMode = null;
  folderDialogId = null;
}

function startInlineRename(target: PersistentBrowserItem): void {
  closeContext();
  folderContextId = null;
  inlineRenameTarget = target;
  inlineRenameDraft = target.name;
  window.setTimeout(() => {
    inlineRenameInput?.focus();
    inlineRenameInput?.select();
  });
}

function commitInlineRename(): void {
  const target = inlineRenameTarget;
  const name = inlineRenameDraft.trim();
  if (!target || !name) return;
  if (target.kind === 'folder') onRenameFolder(target.id, name);
  else if (target.kind === 'model') onRenameModel(target.id, name);
  else if (target.kind === 'material') onRenameMaterial(target.id, name);
  else if (target.kind === 'texture') onRenameTexture(target.id, name);
  else onRenameParticles(target.id, name);
  selectedItems = selectedItems.map((item) =>
    itemKey(item) === itemKey(target) ? { ...item, name } as BrowserItem : item,
  );
  inlineRenameTarget = null;
}

function cancelInlineRename(): void {
  inlineRenameTarget = null;
}

function handleInlineRenameKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    event.preventDefault();
    commitInlineRename();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    cancelInlineRename();
  }
}

function openAssetContext(event: MouseEvent, target: AssetContextTarget): void {
  event.preventDefault();
  event.stopPropagation();
  if (!isSelected(target)) selectAsset(target);
  contextTarget = target;
  contextPanel = 'actions';
  contextMenuPosition = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 250)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 430)),
  };
  addMenuOpen = false;
  folderContextId = null;
}

function openFolderContext(event: MouseEvent, id: AssetFolderId): void {
  event.preventDefault();
  event.stopPropagation();
  const target: FolderTarget = { kind: 'folder', id, name: assetLibrary.folders[id]?.name ?? 'Folder' };
  if (!isSelected(target)) selectItem(target);
  folderContextId = id;
  folderContextPanel = 'actions';
  folderMenuPosition = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 210)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 320)),
  };
  addMenuOpen = false;
  contextTarget = null;
}

function closeContext(): void {
  contextTarget = null;
  contextPanel = 'actions';
}

function openBrowserContext(event: MouseEvent): void {
  if (event.target !== event.currentTarget) return;
  event.preventDefault();
  clearSelection();
  addPanel = 'root';
  addMenuPosition = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 286)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 300)),
  };
  addMenuOpen = true;
  contextTarget = null;
  folderContextId = null;
}

function handleCanvasClick(event: MouseEvent): void {
  if (event.target === event.currentTarget) clearSelection();
}

function beginDrag(event: DragEvent, payload: ProjectAssetDragPayload, target?: BrowserItem): void {
  event.stopPropagation();
  draggedPayload = payload;
  const targetReference = target ? itemReference(target) : null;
  draggedItems = target && isSelected(target)
    ? persistentSelection
    : targetReference ? [targetReference] : [];
  if (event.dataTransfer) writeProjectAssetDrag(event.dataTransfer, payload);
}

function endDrag(): void {
  draggedPayload = null;
  draggedItems = [];
  dropFolderId = null;
}

function allowFolderDrop(event: DragEvent, folderId: AssetFolderId | null): void {
  const payload = draggedPayload;
  if ((!payload || payload.kind === 'builtin') && !draggedItems.length) return;
  const items = draggedItems.length
    ? draggedItems
    : payload?.kind === 'folder'
      ? [{ kind: 'folder', id: payload.folderId } as AssetLibraryItemReference]
      : payload
        ? (() => {
            const assetId = projectAssetIdFromDragPayload(payload);
            return assetId ? [{ kind: 'asset', id: assetId } as AssetLibraryItemReference] : [];
          })()
        : [];
  if (!canMoveSelectionTo(folderId, items)) return;
  event.preventDefault();
  event.stopPropagation();
  dropFolderId = folderId ?? 'root';
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}

function dropIntoFolder(event: DragEvent, folderId: AssetFolderId | null): void {
  event.preventDefault();
  event.stopPropagation();
  const payload = draggedPayload ?? readProjectAssetDrag(event.dataTransfer);
  const batch = draggedItems;
  endDrag();
  if (batch.length) {
    onMoveItems(batch, folderId);
    return;
  }
  if (!payload || payload.kind === 'builtin') return;
  if (payload.kind === 'folder') onMoveFolder(payload.folderId, folderId);
  else {
    const assetId = projectAssetIdFromDragPayload(payload);
    if (assetId) onMoveAsset(assetId, folderId);
  }
}

function moveContextAsset(folderId: AssetFolderId | null): void {
  if (persistentSelection.length && canMoveSelectionTo(folderId))
    onMoveItems(persistentSelection, folderId);
  closeContext();
  folderContextId = null;
  folderContextPanel = 'actions';
}

function contextUsageCount(): number {
  if (contextTarget?.kind === 'model') return modelUsageCount(contextTarget.id);
  if (contextTarget?.kind === 'material') return materialUsageCount(contextTarget.id);
  if (contextTarget?.kind === 'texture') return textureUsageCount(contextTarget.id);
  if (contextTarget?.kind === 'particles') return particleUsageCount(contextTarget.id);
  return 0;
}

function selectedUsageCount(target: AssetContextTarget): number {
  if (target.kind === 'model') return modelUsageCount(target.id);
  if (target.kind === 'material') return materialUsageCount(target.id);
  if (target.kind === 'texture') return textureUsageCount(target.id);
  if (target.kind === 'particles') return particleUsageCount(target.id);
  return 0;
}

function selectedCanDelete(target: AssetContextTarget): boolean {
  if (target.kind === 'builtin') return false;
  if (selectedUsageCount(target) > 0) return false;
  if (target.kind === 'material') return Object.keys(materials.assets).length > 1;
  if (target.kind === 'particles') return Object.keys(scatter.assets).length > 1;
  return true;
}

function selectedDeleteReason(target: AssetContextTarget): string {
  if (target.kind === 'builtin') return 'Built-in assets cannot be deleted';
  const usage = selectedUsageCount(target);
  if (usage > 0) return `${target.name} is currently in use`;
  if (target.kind === 'material' && Object.keys(materials.assets).length <= 1)
    return 'Keep at least one material';
  if (target.kind === 'particles' && Object.keys(scatter.assets).length <= 1)
    return 'Keep at least one particle system';
  return `Delete ${target.name}`;
}

function selectionCanDelete(): boolean {
  if (!persistentSelection.length || persistentSelection.length !== selectedItems.length) return false;
  const selectedMaterialCount = selectedItems.filter((item) => item.kind === 'material').length;
  const selectedParticleCount = selectedItems.filter((item) => item.kind === 'particles').length;
  if (Object.keys(materials.assets).length - selectedMaterialCount < 1) return false;
  if (Object.keys(scatter.assets).length - selectedParticleCount < 1) return false;
  return selectedItems.every((item) =>
    item.kind === 'folder'
      ? assetFolderIsEmpty(assetLibrary, item.id)
      : item.kind !== 'builtin' && selectedUsageCount(item) === 0,
  );
}

function selectionDeleteReason(): string {
  if (!selectedItems.length) return 'Select assets to delete';
  if (selectedItems.length === 1) {
    const item = selectedItems[0]!;
    if (item.kind === 'folder')
      return assetFolderIsEmpty(assetLibrary, item.id) ? `Delete ${item.name}` : 'Folder must be empty';
    return selectedDeleteReason(item);
  }
  if (selectedItems.some((item) => item.kind === 'builtin')) return 'Built-in assets cannot be deleted';
  if (selectedItems.some((item) => item.kind === 'folder' && !assetFolderIsEmpty(assetLibrary, item.id)))
    return 'Folders must be empty before deletion';
  if (selectedItems.some((item) => item.kind !== 'folder' && selectedUsageCount(item) > 0))
    return 'One or more selected assets are in use';
  const selectedMaterialCount = selectedItems.filter((item) => item.kind === 'material').length;
  if (Object.keys(materials.assets).length - selectedMaterialCount < 1) return 'Keep at least one material';
  const selectedParticleCount = selectedItems.filter((item) => item.kind === 'particles').length;
  if (Object.keys(scatter.assets).length - selectedParticleCount < 1) return 'Keep at least one particle system';
  return `Delete ${selectedItems.length} selected ${selectedItems.length === 1 ? 'item' : 'items'}`;
}

function deleteSelection(): void {
  if (!selectionCanDelete()) return;
  onDeleteItems(persistentSelection);
  clearSelection();
  closeContext();
  folderContextId = null;
}

function renameSelectedAsset(): void {
  if (selectedItems.length !== 1 || !primarySelection || primarySelection.kind === 'builtin') return;
  startInlineRename(primarySelection as PersistentBrowserItem);
}

function copySelection(mode: 'cut' | 'copy'): void {
  if (!persistentSelection.length) return;
  clipboard = { mode, items: [...persistentSelection] };
  closeContext();
  folderContextId = null;
}

function pasteClipboard(): void {
  if (!clipboard?.items.length) return;
  pasteClipboardInto(activeFolderId);
}

function pasteClipboardInto(destinationId: AssetFolderId | null): void {
  if (!clipboard?.items.length) return;
  if (clipboard.mode === 'cut') {
    if (!canMoveSelectionTo(destinationId, clipboard.items)) return;
    onMoveItems(clipboard.items, destinationId);
    clipboard = null;
  } else onDuplicateItems(clipboard.items, destinationId);
  clearSelection();
  folderContextId = null;
}

function canMoveSelectionTo(
  destinationId: AssetFolderId | null,
  items: readonly AssetLibraryItemReference[] = persistentSelection,
): boolean {
  if (!destinationId) return true;
  const destinationAncestors = new Set(
    assetFolderAncestors(assetLibrary, destinationId).map((folder) => folder.id),
  );
  return !items.some((item) =>
    item.kind === 'folder' && (item.id === destinationId || destinationAncestors.has(item.id)),
  );
}

function renameContextFolder(): void {
  if (!folderContextId) return;
  const folder = assetLibrary.folders[folderContextId];
  if (!folder) return;
  if (visibleItems.some((item) => item.kind === 'folder' && item.id === folder.id))
    startInlineRename({ kind: 'folder', id: folder.id, name: folder.name });
  else openFolderDialog('rename', folder.id);
}

function openSelectedAsset(): void {
  if (selectedItems.length !== 1) return;
  const target = selectedTarget;
  if (selectedFolderId) {
    selectScope(selectedFolderId);
    return;
  }
  if (!target) return;
  if (target.kind === 'model') onQuickAddModel(target.id);
  else if (target.kind === 'builtin') onQuickAddBuiltinMesh(target.id);
  else if (target.kind === 'material') onOpenMaterial(target.id);
  else if (target.kind === 'particles') onOpenParticles(target.id);
}

function handleBrowserKeydown(event: KeyboardEvent): void {
  const element = event.target instanceof HTMLElement ? event.target : null;
  if (element?.matches('input, select, textarea')) return;
  const command = event.metaKey || event.ctrlKey;
  if (command && event.key.toLocaleLowerCase() === 'a') {
    event.preventDefault();
    event.stopPropagation();
    selectedItems = [...visibleItems];
    selectionAnchorKey = selectedItems.length ? itemKey(selectedItems[0]!) : '';
  } else if (command && event.key.toLocaleLowerCase() === 'c') {
    event.preventDefault();
    event.stopPropagation();
    copySelection('copy');
  } else if (command && event.key.toLocaleLowerCase() === 'x') {
    event.preventDefault();
    event.stopPropagation();
    copySelection('cut');
  } else if (command && event.key.toLocaleLowerCase() === 'v') {
    event.preventDefault();
    event.stopPropagation();
    pasteClipboard();
  } else if (event.key === 'Enter' && selectedItems.length === 1) {
    event.preventDefault();
    event.stopPropagation();
    openSelectedAsset();
  } else if (event.key === 'F2') {
    event.preventDefault();
    event.stopPropagation();
    renameSelectedAsset();
  } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedItems.length) {
    event.preventDefault();
    event.stopPropagation();
    deleteSelection();
  }
}

function runContextAction(action: 'place' | 'quick-add' | 'open' | 'duplicate' | 'activate' | 'rename' | 'delete'): void {
  const target = contextTarget;
  if (!target) return;
  if (action === 'rename' && target.kind !== 'builtin') {
    startInlineRename(target);
    return;
  }
  if (target.kind === 'model') {
    if (action === 'place') onAddModel(target.id);
    else if (action === 'quick-add') onQuickAddModel(target.id);
    else if (action === 'delete') onDeleteModel(target.id);
  } else if (target.kind === 'builtin') {
    if (action === 'place') onAddBuiltinMesh(target.id);
    else if (action === 'quick-add') onQuickAddBuiltinMesh(target.id);
  } else if (target.kind === 'material') {
    if (action === 'open') onOpenMaterial(target.id);
    else if (action === 'duplicate') onDuplicateMaterial(target.id);
    else if (action === 'delete') onDeleteMaterial(target.id);
  } else if (target.kind === 'texture') {
    if (action === 'delete') onDeleteTexture(target.id);
  } else if (target.kind === 'particles') {
    if (action === 'open') onOpenParticles(target.id);
    else if (action === 'activate') onActivateParticles(target.id);
    else if (action === 'duplicate') onDuplicateParticles(target.id);
    else if (action === 'delete') onDeleteParticles(target.id);
  }
  closeContext();
}

function startResize(event: PointerEvent): void {
  if (collapsed) return;
  const startY = event.clientY;
  const startHeight = height;
  const move = (moveEvent: PointerEvent): void => onHeight(Math.max(150, Math.min(440, startHeight + startY - moveEvent.clientY)));
  const stop = (): void => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
}

function handleWindowPointerDown(event: PointerEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  if (addMenuOpen && !target?.closest('.asset-add-menu') && !target?.closest('.asset-add-button'))
    addMenuOpen = false;
  if (contextTarget && !target?.closest('.asset-context-menu')) closeContext();
  if (folderContextId && !target?.closest('.asset-folder-context-menu')) folderContextId = null;
}

function handleWindowKeydown(event: KeyboardEvent): void {
  if (event.target instanceof Node && assetBrowserDock?.contains(event.target)) {
    handleBrowserKeydown(event);
    if (event.defaultPrevented) return;
  }
  if (event.key !== 'Escape') return;
  if (inlineRenameTarget) cancelInlineRename();
  else if (folderDialogMode) folderDialogMode = null;
  else if (contextTarget) closeContext();
  else if (folderContextId) folderContextId = null;
  else if (addMenuOpen) {
    addMenuOpen = false;
    addButton.focus();
  }
}
</script>

<svelte:window on:pointerdown={handleWindowPointerDown} on:keydown={handleWindowKeydown} />

<aside bind:this={assetBrowserDock} class:collapsed class="asset-browser-dock" aria-label="Project assets" style={`--asset-browser-height: ${height}px`}>
  <button class="asset-browser-resizer" aria-label="Resize project assets" on:pointerdown={startResize}></button>
  <header class="asset-browser-header">
    <div class="asset-browser-title"><Icon name="folder-open" /><h2>Project assets</h2><span>{countFor('all')}</span></div>
    {#if !collapsed}
      <label class="asset-browser-search"><span class="visually-hidden">Search project assets</span><input type="search" placeholder="Search assets…" aria-label="Search assets" bind:value={query} /></label>
    {/if}
    <button class="icon-button compact" aria-label={collapsed ? 'Expand project assets' : 'Collapse project assets'} title={collapsed ? 'Expand project assets' : 'Collapse project assets'} aria-expanded={!collapsed} on:click={() => onCollapsed(!collapsed)}><Icon name={collapsed ? 'chevron-up' : 'chevron-down'} /></button>
  </header>

  {#if !collapsed}
    <div class="asset-browser-body">
      <nav class="asset-folder-tree" aria-label="Asset folders">
        {#each categories as item}
          <button class:active={scope === item.id} class:drop-target={item.id === 'all' && dropFolderId === 'root'} aria-pressed={scope === item.id} on:click={() => selectScope(item.id)} on:dragover={item.id === 'all' ? (event) => allowFolderDrop(event, null) : undefined} on:dragleave={item.id === 'all' ? () => (dropFolderId = null) : undefined} on:drop={item.id === 'all' ? (event) => dropIntoFolder(event, null) : undefined}>
            <Icon name={item.icon} /><span>{item.label}</span><output>{countFor(item.id)}</output>
          </button>
        {/each}
        {#if folders.length}
          <div class="asset-folder-divider" aria-hidden="true"></div>
          {#each folders as folder (folder.id)}
            <button class:active={scope === folder.id} class:drop-target={dropFolderId === folder.id} class="asset-user-folder" style={`--folder-depth: ${folder.depth}`} aria-pressed={scope === folder.id} draggable="true" on:click={() => selectScope(folder.id)} on:contextmenu={(event) => openFolderContext(event, folder.id)} on:dragstart={(event) => beginDrag(event, { kind: 'folder', folderId: folder.id })} on:dragend={endDrag} on:dragover={(event) => allowFolderDrop(event, folder.id)} on:dragleave={() => (dropFolderId = null)} on:drop={(event) => dropIntoFolder(event, folder.id)}>
              <Icon name="folder" /><span>{folder.name}</span><output>{folderCount(folder.id)}</output>
            </button>
          {/each}
        {/if}
      </nav>

      <div class="asset-browser-content">
        <div class="asset-browser-toolbar">
          <nav class="asset-browser-path" aria-label="Current asset folder">
            <Icon name="folder-open" />
            <button aria-current={scope === 'all' ? 'page' : undefined} on:click={() => selectScope('all')}>Assets</button>
            {#if activeFolderId}
              {#each breadcrumbs as folder (folder.id)}
                <Icon name="chevron-right" />
                <button aria-current={folder.id === activeFolderId ? 'page' : undefined} on:click={() => selectScope(folder.id)}>{folder.name}</button>
              {/each}
            {:else if scope !== 'all'}
              <Icon name="chevron-right" /><strong>{scopeLabel}</strong>
            {/if}
            <output>{resultCount} items</output>
          </nav>
          <div class="asset-browser-create-actions" aria-label="Asset actions">
            {#if selectedItems.length}
              <span class="asset-selection-count">{selectedItems.length} selected</span>
              {#if selectedItems.length === 1 && primarySelection?.kind !== 'builtin'}
                <button aria-label={`Rename ${primarySelection?.name ?? 'selected item'}`} title="Rename (F2)" on:click={renameSelectedAsset}><Icon name="edit" /><span>Rename</span></button>
              {/if}
              {#if persistentSelection.length}
                <button class="icon-button compact" aria-label="Cut selected assets" title="Cut (⌘X)" on:click={() => copySelection('cut')}><Icon name="cut" /></button>
                <button class="icon-button compact" aria-label="Copy selected assets" title="Copy (⌘C)" on:click={() => copySelection('copy')}><Icon name="copy" /></button>
              {/if}
              <button class="icon-button compact" aria-label={selectedItems.length === 1 ? `Delete ${primarySelection?.name ?? 'selected item'}` : 'Delete selected assets'} title={selectionDeleteReason()} disabled={!selectionCanDelete()} on:click={deleteSelection}><Icon name="trash" /></button>
            {/if}
            {#if clipboard?.items.length}
              <button class="icon-button compact" aria-label={`Paste ${clipboard.items.length} ${clipboard.items.length === 1 ? 'asset' : 'assets'} here`} title="Paste (⌘V)" on:click={pasteClipboard}><Icon name="paste" /></button>
            {/if}
            <div class="asset-view-toggle" role="group" aria-label="Asset view">
              <button class="icon-button compact" aria-label="Grid view" title="Grid view" aria-pressed={viewMode === 'grid'} on:click={() => setViewMode('grid')}><Icon name="grid" /></button>
              <button class="icon-button compact" aria-label="List view" title="List view" aria-pressed={viewMode === 'list'} on:click={() => setViewMode('list')}><Icon name="list" /></button>
            </div>
            <label class="asset-import-button"><Icon name="download" /><span>Import</span><input class="visually-hidden" type="file" multiple accept=".glb,model/gltf-binary,image/png,image/jpeg,image/webp" aria-label="Import assets" on:change={importSelectedFiles} /></label>
            <button class="asset-add-button" bind:this={addButton} aria-label="Add asset" aria-haspopup="menu" aria-expanded={addMenuOpen} on:click={toggleAddMenu}><Icon name="plus" /><span>Add</span><Icon name="chevron-down" /></button>
          </div>
        </div>
        <p class="visually-hidden" aria-live="polite">{resultCount} matching assets</p>

        <!-- The file canvas must accept native context-menu and drop gestures on its blank area. -->
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div bind:this={assetCanvas} class:list-view={viewMode === 'list'} class:drop-target={dropFolderId === (activeFolderId ?? 'root')} class="asset-browser-scroll" role="list" aria-label="Project asset files" on:click={handleCanvasClick} on:contextmenu={openBrowserContext} on:dragover={(event) => allowFolderDrop(event, activeFolderId)} on:dragleave={(event) => { if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return; dropFolderId = null; }} on:drop={(event) => dropIntoFolder(event, activeFolderId)}>
          {#each visibleFolders as folder (folder.id)}
            <article class:selected={selectedKeySet.has(`folder:${folder.id}`)} class:cut={clipboardCutKeys.has(`folder:${folder.id}`)} class:drop-target={dropFolderId === folder.id} class="asset-tile folder-tile" role="listitem" draggable="true" data-asset-kind="folder" on:contextmenu={(event) => openFolderContext(event, folder.id)} on:dragstart={(event) => beginDrag(event, { kind: 'folder', folderId: folder.id }, { kind: 'folder', id: folder.id, name: folder.name })} on:dragend={endDrag} on:dragover={(event) => allowFolderDrop(event, folder.id)} on:dragleave={() => (dropFolderId = null)} on:drop={(event) => dropIntoFolder(event, folder.id)}>
              <button class="asset-tile-primary" draggable="true" aria-label={`Select folder ${folder.name}`} aria-pressed={selectedKeySet.has(`folder:${folder.id}`)} title="Double-click to open" on:dragstart={(event) => beginDrag(event, { kind: 'folder', folderId: folder.id }, { kind: 'folder', id: folder.id, name: folder.name })} on:click={(event) => selectFolder(folder.id, event)} on:dblclick={() => selectScope(folder.id)}><span class="asset-tile-icon folder"><Icon name="folder" /></span><strong>{folder.name}</strong><span>{folderCount(folder.id)} items</span></button>
              {#if inlineRenameTarget?.kind === 'folder' && inlineRenameTarget.id === folder.id}<input class="asset-inline-rename" bind:this={inlineRenameInput} bind:value={inlineRenameDraft} aria-label={`Rename ${folder.name}`} on:click|stopPropagation on:blur={commitInlineRename} on:keydown={handleInlineRenameKeydown} />{/if}
            </article>
          {/each}

          {#each builtinMeshes as kind (kind)}
            <article class:selected={selectedKeySet.has(`builtin:${kind}`)} class="asset-tile" role="listitem" draggable="true" data-asset-kind="builtin" data-builtin-mesh={kind} on:dragstart={(event) => beginDrag(event, { kind: 'builtin', builtin: kind }, { kind: 'builtin', id: kind, name: BUILTIN_MESH_DESCRIPTORS[kind].name })} on:dragend={endDrag} on:contextmenu={(event) => openAssetContext(event, { kind: 'builtin', id: kind, name: BUILTIN_MESH_DESCRIPTORS[kind].name })}>
              <button class="asset-tile-primary" draggable="true" aria-label={`Select built-in ${BUILTIN_MESH_DESCRIPTORS[kind].name}`} aria-pressed={selectedKeySet.has(`builtin:${kind}`)} title={`Drag to the viewport to place ${BUILTIN_MESH_DESCRIPTORS[kind].name}`} on:dragstart={(event) => beginDrag(event, { kind: 'builtin', builtin: kind }, { kind: 'builtin', id: kind, name: BUILTIN_MESH_DESCRIPTORS[kind].name })} on:click={(event) => selectAsset({ kind: 'builtin', id: kind, name: BUILTIN_MESH_DESCRIPTORS[kind].name }, event)} on:dblclick={() => onQuickAddBuiltinMesh(kind)}><span class={`asset-tile-icon builtin ${kind}`}><Icon name={kind === 'cube' ? 'box' : kind === 'sphere' ? 'circle' : 'cylinder'} /></span><strong>{BUILTIN_MESH_DESCRIPTORS[kind].name}</strong><span>{builtinUsageCount(kind)} placed</span></button>
            </article>
          {/each}

          {#each modelAssets as asset (asset.id)}
            <article class:selected={selectedKeySet.has(`model:${asset.id}`)} class:cut={clipboardCutKeys.has(`model:${asset.id}`)} class="asset-tile" role="listitem" draggable="true" data-asset-kind="model" data-model-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, { kind: 'model', assetId: asset.id }, { kind: 'model', id: asset.id, name: asset.name })} on:dragend={endDrag} on:contextmenu={(event) => openAssetContext(event, { kind: 'model', id: asset.id, name: asset.name })}>
              <button class="asset-tile-primary" draggable="true" aria-label={`Select model ${asset.name}`} aria-pressed={selectedKeySet.has(`model:${asset.id}`)} title={`Drag to the viewport to place ${asset.name}`} on:dragstart={(event) => beginDrag(event, { kind: 'model', assetId: asset.id }, { kind: 'model', id: asset.id, name: asset.name })} on:click={(event) => selectAsset({ kind: 'model', id: asset.id, name: asset.name }, event)} on:dblclick={() => onQuickAddModel(asset.id)}><span class="asset-tile-icon"><Icon name="box" /></span><strong>{asset.name}</strong><span>{modelUsageCount(asset.id)} placed</span></button>
              {#if inlineRenameTarget?.kind === 'model' && inlineRenameTarget.id === asset.id}<input class="asset-inline-rename" bind:this={inlineRenameInput} bind:value={inlineRenameDraft} aria-label={`Rename ${asset.name}`} on:click|stopPropagation on:blur={commitInlineRename} on:keydown={handleInlineRenameKeydown} />{/if}
            </article>
          {/each}

          {#each materialAssets as asset (asset.id)}
            <article class:selected={selectedKeySet.has(`material:${asset.id}`)} class:cut={clipboardCutKeys.has(`material:${asset.id}`)} class="asset-tile" role="listitem" draggable="true" data-asset-kind="material" data-material-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, { kind: 'material', assetId: asset.id }, { kind: 'material', id: asset.id, name: asset.name })} on:dragend={endDrag} on:contextmenu={(event) => openAssetContext(event, { kind: 'material', id: asset.id, name: asset.name })}>
              <button class="asset-tile-primary" draggable="true" aria-label={`Select material ${asset.name}`} aria-pressed={selectedKeySet.has(`material:${asset.id}`)} title={`Drag onto a scene object to apply ${asset.name}`} on:dragstart={(event) => beginDrag(event, { kind: 'material', assetId: asset.id }, { kind: 'material', id: asset.id, name: asset.name })} on:click={(event) => selectAsset({ kind: 'material', id: asset.id, name: asset.name }, event)} on:dblclick={() => onOpenMaterial(asset.id)}><span class="asset-tile-icon material"><Icon name="material" /></span><strong>{asset.name}</strong><span>{materialSurfaceLabel(asset)} · {materialUsageCount(asset.id)} slots</span></button>
              {#if inlineRenameTarget?.kind === 'material' && inlineRenameTarget.id === asset.id}<input class="asset-inline-rename" bind:this={inlineRenameInput} bind:value={inlineRenameDraft} aria-label={`Rename ${asset.name}`} on:click|stopPropagation on:blur={commitInlineRename} on:keydown={handleInlineRenameKeydown} />{/if}
            </article>
          {/each}

          {#each textureAssets as asset (asset.id)}
            <article class:selected={selectedKeySet.has(`texture:${asset.id}`)} class:cut={clipboardCutKeys.has(`texture:${asset.id}`)} class="asset-tile" role="listitem" draggable="true" data-asset-kind="texture" data-texture-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, { kind: 'texture', assetId: asset.id }, { kind: 'texture', id: asset.id, name: asset.name })} on:dragend={endDrag} on:contextmenu={(event) => openAssetContext(event, { kind: 'texture', id: asset.id, name: asset.name })}><button class="asset-tile-primary" draggable="true" aria-label={`Select texture ${asset.name}`} aria-pressed={selectedKeySet.has(`texture:${asset.id}`)} title="Select this texture" on:dragstart={(event) => beginDrag(event, { kind: 'texture', assetId: asset.id }, { kind: 'texture', id: asset.id, name: asset.name })} on:click={(event) => selectAsset({ kind: 'texture', id: asset.id, name: asset.name }, event)}><span class="asset-tile-icon texture"><Icon name="image" /></span><strong>{asset.name}</strong><span>{asset.width} × {asset.height}</span></button>{#if inlineRenameTarget?.kind === 'texture' && inlineRenameTarget.id === asset.id}<input class="asset-inline-rename" bind:this={inlineRenameInput} bind:value={inlineRenameDraft} aria-label={`Rename ${asset.name}`} on:click|stopPropagation on:blur={commitInlineRename} on:keydown={handleInlineRenameKeydown} />{/if}</article>
          {/each}

          {#each particleAssets as asset (asset.id)}
            <article class:active={scatter.activeAssetId === asset.id} class:selected={selectedKeySet.has(`particles:${asset.id}`)} class:cut={clipboardCutKeys.has(`particles:${asset.id}`)} class="asset-tile" role="listitem" draggable="true" data-asset-kind="particles" data-particle-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, { kind: 'particles', assetId: asset.id }, { kind: 'particles', id: asset.id, name: asset.name })} on:dragend={endDrag} on:contextmenu={(event) => openAssetContext(event, { kind: 'particles', id: asset.id, name: asset.name })}>
              <button class="asset-tile-primary" draggable="true" aria-label={`Select particle system ${asset.name}`} aria-pressed={selectedKeySet.has(`particles:${asset.id}`)} title={`Double-click to open ${asset.name}`} on:dragstart={(event) => beginDrag(event, { kind: 'particles', assetId: asset.id }, { kind: 'particles', id: asset.id, name: asset.name })} on:click={(event) => selectAsset({ kind: 'particles', id: asset.id, name: asset.name }, event)} on:dblclick={() => onOpenParticles(asset.id)}><span class="asset-tile-icon particles"><Icon name="particles" /></span><strong>{asset.name}</strong><span>{scatter.activeAssetId === asset.id ? 'In scene' : `${asset.graph.nodes.length} nodes`}</span></button>
              {#if inlineRenameTarget?.kind === 'particles' && inlineRenameTarget.id === asset.id}<input class="asset-inline-rename" bind:this={inlineRenameInput} bind:value={inlineRenameDraft} aria-label={`Rename ${asset.name}`} on:click|stopPropagation on:blur={commitInlineRename} on:keydown={handleInlineRenameKeydown} />{/if}
            </article>
          {/each}

          {#if resultCount === 0}
            <p class="asset-browser-empty">{normalizedQuery ? 'No assets match this search.' : activeFolderId ? 'This folder is empty. Use Add or drag assets here.' : scope === 'models' ? 'Use Import for GLB files, or Add for built-in meshes.' : scope === 'textures' ? 'Use Import to add a PNG, JPEG, or WebP texture.' : 'This view is empty.'}</p>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</aside>

{#if addMenuOpen}
  <div class="editor-context-menu asset-add-menu" role="menu" aria-label="Add asset" style={`left: ${addMenuPosition.x}px; top: ${addMenuPosition.y}px`}>
    {#if addPanel === 'root'}
      {#if clipboard?.items.length}<button role="menuitem" on:click={pasteClipboard}><Icon name="paste" /><span><strong>Paste</strong><small>{clipboard.items.length} {clipboard.items.length === 1 ? 'item' : 'items'} into {scopeLabel}</small></span><kbd>⌘V</kbd></button>{/if}
      <button role="menuitem" on:click={() => openFolderDialog('create')}><Icon name="folder" /><span><strong>New folder</strong><small>Organize project assets</small></span></button>
      <button role="menuitem" aria-haspopup="menu" on:click={() => (addPanel = 'material')}><Icon name="material" /><span><strong>Material</strong><small>Create an IBR material</small></span><Icon name="chevron-right" /></button>
      <button role="menuitem" aria-haspopup="menu" on:click={() => (addPanel = 'mesh')}><Icon name="box" /><span><strong>Mesh</strong><small>Add a built-in primitive</small></span><Icon name="chevron-right" /></button>
      <button role="menuitem" on:click={() => { addMenuOpen = false; onAddTerrain(); }}><Icon name="terrain" /><span><strong>Terrain</strong><small>Place the editable heightfield</small></span></button>
      <button role="menuitem" on:click={createParticles}><Icon name="particles" /><span><strong>Particle system</strong><small>Author procedural placement</small></span></button>
    {:else if addPanel === 'material'}
      <button class="context-menu-back" role="menuitem" on:click={() => (addPanel = 'root')}><Icon name="arrow-left" /><span><strong>Material</strong></span></button>
      {#each IBR_SURFACE_KINDS as kind}
        <button role="menuitem" aria-label={`Create ${IBR_SURFACE_DESCRIPTORS[kind].label} material`} on:click={() => createMaterial(kind)}><Icon name="material" /><span><strong>{IBR_SURFACE_DESCRIPTORS[kind].label}</strong><small>{IBR_SURFACE_DESCRIPTORS[kind].description}</small></span></button>
      {/each}
    {:else}
      <button class="context-menu-back" role="menuitem" on:click={() => (addPanel = 'root')}><Icon name="arrow-left" /><span><strong>Mesh</strong></span></button>
      {#each primitiveKinds as kind}
        <button role="menuitem" on:click={() => { addMenuOpen = false; onAddBuiltinMesh(kind); }}><Icon name={kind === 'cube' ? 'box' : kind === 'sphere' ? 'circle' : 'cylinder'} /><span><strong>{BUILTIN_MESH_DESCRIPTORS[kind].name}</strong><small>{BUILTIN_MESH_DESCRIPTORS[kind].description}</small></span></button>
      {/each}
    {/if}
  </div>
{/if}

{#if contextTarget}
  <div class="editor-context-menu asset-context-menu" role="menu" aria-label={`${contextTarget.name} actions`} style={`left: ${contextMenuPosition.x}px; top: ${contextMenuPosition.y}px`}>
    {#if contextPanel === 'move' && contextTarget.kind !== 'builtin'}
      <button class="context-menu-back" role="menuitem" on:click={() => (contextPanel = 'actions')}><Icon name="arrow-left" /><span><strong>Move to folder</strong></span></button>
      <button role="menuitem" on:click={() => moveContextAsset(null)}><Icon name="folder-open" /><span><strong>Assets</strong><small>Project root</small></span></button>
      {#each folders as folder (folder.id)}
        <button role="menuitem" disabled={!canMoveSelectionTo(folder.id)} on:click={() => moveContextAsset(folder.id)}><Icon name="folder" /><span><strong>{folder.name}</strong></span></button>
      {/each}
    {:else}
      {#if contextTarget.kind === 'model'}
        <button role="menuitem" on:click={() => runContextAction('place')}><Icon name="plus" /><span><strong>Place in scene</strong></span></button>
        <button role="menuitem" on:click={() => runContextAction('quick-add')}><Icon name="box" /><span><strong>Add at origin</strong></span></button>
      {:else if contextTarget.kind === 'builtin'}
        <button role="menuitem" on:click={() => runContextAction('place')}><Icon name="plus" /><span><strong>Place in scene</strong></span></button>
        <button role="menuitem" on:click={() => runContextAction('quick-add')}><Icon name="box" /><span><strong>Add at origin</strong></span></button>
      {:else if contextTarget.kind === 'material'}
        <button role="menuitem" on:click={() => runContextAction('open')}><Icon name="material" /><span><strong>Open material</strong></span></button>
        <button role="menuitem" on:click={() => runContextAction('duplicate')}><Icon name="copy" /><span><strong>Duplicate</strong></span></button>
      {:else if contextTarget.kind === 'particles'}
        <button role="menuitem" on:click={() => runContextAction('open')}><Icon name="particles" /><span><strong>Open particle system</strong></span></button>
        <button role="menuitem" disabled={scatter.activeAssetId === contextTarget.id} on:click={() => runContextAction('activate')}><Icon name="particles" /><span><strong>Use in scene</strong></span></button>
        <button role="menuitem" on:click={() => runContextAction('duplicate')}><Icon name="copy" /><span><strong>Duplicate</strong></span></button>
      {/if}
      {#if contextTarget.kind !== 'builtin' && persistentSelection.length}
        <button role="menuitem" on:click={() => copySelection('cut')}><Icon name="cut" /><span><strong>Cut</strong><small>{persistentSelection.length > 1 ? `${persistentSelection.length} selected items` : 'Move with paste'}</small></span><kbd>⌘X</kbd></button>
        <button role="menuitem" on:click={() => copySelection('copy')}><Icon name="copy" /><span><strong>Copy</strong><small>{persistentSelection.length > 1 ? `${persistentSelection.length} selected items` : 'Duplicate with paste'}</small></span><kbd>⌘C</kbd></button>
      {/if}
      {#if contextTarget.kind !== 'builtin' && selectedItems.length === 1}
        <button role="menuitem" on:click={() => runContextAction('rename')}><Icon name="edit" /><span><strong>Rename</strong></span></button>
      {/if}
      {#if contextTarget.kind !== 'builtin'}
        <button role="menuitem" on:click={() => (contextPanel = 'move')}><Icon name="folder" /><span><strong>Move to folder</strong></span><Icon name="chevron-right" /></button>
      {/if}
      {#if contextTarget.kind === 'model'}
        <button role="menuitem" disabled={!selectionCanDelete()} on:click={deleteSelection}><Icon name="trash" /><span><strong>Delete</strong><small>{contextUsageCount() > 0 ? `Used by ${contextUsageCount()} scene ${contextUsageCount() === 1 ? 'object' : 'objects'}` : persistentSelection.length > 1 ? `Remove ${persistentSelection.length} selected items` : 'Remove imported model'}</small></span></button>
      {:else if contextTarget.kind === 'material'}
        <button role="menuitem" disabled={!selectionCanDelete()} on:click={deleteSelection}><Icon name="trash" /><span><strong>Delete</strong><small>{contextUsageCount() > 0 ? `Assigned to ${contextUsageCount()} ${contextUsageCount() === 1 ? 'slot' : 'slots'}` : Object.keys(materials.assets).length <= 1 ? 'Keep at least one material' : persistentSelection.length > 1 ? `Remove ${persistentSelection.length} selected items` : 'Remove material'}</small></span></button>
      {:else if contextTarget.kind === 'texture'}
        <button role="menuitem" disabled={!selectionCanDelete()} on:click={deleteSelection}><Icon name="trash" /><span><strong>Delete</strong><small>{contextUsageCount() > 0 ? `Used by ${contextUsageCount()} ${contextUsageCount() === 1 ? 'asset' : 'assets'}` : persistentSelection.length > 1 ? `Remove ${persistentSelection.length} selected items` : 'Remove texture'}</small></span></button>
      {:else if contextTarget.kind === 'particles'}
        <button role="menuitem" disabled={!selectionCanDelete()} on:click={deleteSelection}><Icon name="trash" /><span><strong>Delete</strong><small>{particleUsageCount(contextTarget.id) > 0 ? 'Choose another system for the scene first' : Object.keys(scatter.assets).length <= 1 ? 'Keep at least one particle system' : persistentSelection.length > 1 ? `Remove ${persistentSelection.length} selected items` : 'Remove particle system'}</small></span></button>
      {/if}
    {/if}
  </div>
{/if}

{#if folderContextId}
  <div class="editor-context-menu asset-folder-context-menu" role="menu" aria-label={`${assetLibrary.folders[folderContextId]?.name ?? 'Folder'} actions`} style={`left: ${folderMenuPosition.x}px; top: ${folderMenuPosition.y}px`}>
    {#if folderContextPanel === 'move'}
      <button class="context-menu-back" role="menuitem" on:click={() => (folderContextPanel = 'actions')}><Icon name="arrow-left" /><span><strong>Move to folder</strong></span></button>
      <button role="menuitem" on:click={() => moveContextAsset(null)}><Icon name="folder-open" /><span><strong>Assets</strong><small>Project root</small></span></button>
      {#each folders.filter((folder) => !persistentSelection.some((item) => item.kind === 'folder' && item.id === folder.id)) as folder (folder.id)}
        <button role="menuitem" disabled={!canMoveSelectionTo(folder.id)} on:click={() => moveContextAsset(folder.id)}><Icon name="folder" /><span><strong>{folder.name}</strong></span></button>
      {/each}
    {:else}
      <button role="menuitem" on:click={() => copySelection('cut')}><Icon name="cut" /><span><strong>Cut</strong><small>{persistentSelection.length > 1 ? `${persistentSelection.length} selected items` : 'Move with paste'}</small></span><kbd>⌘X</kbd></button>
      <button role="menuitem" on:click={() => copySelection('copy')}><Icon name="copy" /><span><strong>Copy</strong><small>{persistentSelection.length > 1 ? `${persistentSelection.length} selected items` : 'Duplicate with paste'}</small></span><kbd>⌘C</kbd></button>
      {#if clipboard?.items.length}<button role="menuitem" on:click={() => pasteClipboardInto(folderContextId)}><Icon name="paste" /><span><strong>Paste into folder</strong><small>{clipboard.items.length} {clipboard.items.length === 1 ? 'item' : 'items'}</small></span></button>{/if}
      {#if selectedItems.length === 1}<button role="menuitem" on:click={renameContextFolder}><Icon name="edit" /><span><strong>Rename folder</strong></span></button>{/if}
      <button role="menuitem" on:click={() => (folderContextPanel = 'move')}><Icon name="folder" /><span><strong>Move to folder</strong></span><Icon name="chevron-right" /></button>
      <button role="menuitem" disabled={!selectionCanDelete()} on:click={deleteSelection}><Icon name="trash" /><span><strong>Delete</strong><small>{selectionDeleteReason()}</small></span></button>
    {/if}
  </div>
{/if}

{#if folderDialogMode}
  <div class="asset-folder-dialog-backdrop" role="presentation" on:pointerdown={(event) => { if (event.target === event.currentTarget) folderDialogMode = null; }}>
    <div class="asset-folder-dialog" role="dialog" aria-modal="true" aria-labelledby="asset-folder-dialog-title">
      <form on:submit|preventDefault={submitFolderDialog}>
        <h2 id="asset-folder-dialog-title">{folderDialogMode === 'create' ? 'New folder' : 'Rename folder'}</h2>
        <label><span>Folder name</span><input bind:this={folderInput} bind:value={folderDraft} aria-label="Folder name" /></label>
        <nav><button type="button" on:click={() => (folderDialogMode = null)}>Cancel</button><button class="primary" type="submit" disabled={!folderDraft.trim()}>{folderDialogMode === 'create' ? 'Create' : 'Rename'}</button></nav>
      </form>
    </div>
  </div>
{/if}
