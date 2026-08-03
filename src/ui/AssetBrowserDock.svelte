<script lang="ts">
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
import { assetFolderAncestors, assetFolderId, assetFolderIsEmpty, orderedAssetFolders } from '../project/asset-library.js';
import type { ProjectAssetReferenceIndex } from '../project/references.js';
import { BUILTIN_MESH_DESCRIPTORS } from '../project/builtin-meshes.js';
import { IBR_SURFACE_DESCRIPTORS } from '../materials/ibr/presets.js';
import { IBR_SURFACE_KINDS, type IbrSurfaceKind } from '../materials/ibr/types.js';
import Icon, { type IconName } from './Icon.svelte';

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
export let onDeleteFolder: (id: AssetFolderId) => void;
export let onMoveAsset: (assetId: ProjectAssetId, folderId: AssetFolderId | null) => void;

let scope: AssetScope = 'all';
let query = '';
let selectedAssetKey = '';
let draggedAssetId: ProjectAssetId | null = null;
let addMenuOpen = false;
let addPanel: AddPanel = 'root';
let addButton: HTMLButtonElement;
let addMenuPosition = { x: 0, y: 0 };
let contextTarget: AssetContextTarget | null = null;
let contextPanel: ContextPanel = 'actions';
let contextMenuPosition = { x: 0, y: 0 };
let folderContextId: AssetFolderId | null = null;
let folderMenuPosition = { x: 0, y: 0 };
let folderDialogMode: 'create' | 'rename' | null = null;
let folderDialogId: AssetFolderId | null = null;
let folderDraft = '';
let folderInput: HTMLInputElement;
let renameTarget: RenameTarget | null = null;
let renameDraft = '';
let renameInput: HTMLInputElement;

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
$: resultCount = visibleFolders.length + modelAssets.length + materialAssets.length +
  textureAssets.length + particleAssets.length + builtinMeshes.length;
$: scopeLabel = activeFolderId
  ? assetLibrary.folders[activeFolderId]?.name ?? 'Folder'
  : categories.find((item) => item.id === scope)?.label ?? 'Assets';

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
  selectedAssetKey = '';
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

function openRenameDialog(target: RenameTarget): void {
  closeContext();
  renameTarget = target;
  renameDraft = target.name;
  window.setTimeout(() => {
    renameInput?.focus();
    renameInput?.select();
  });
}

function submitRenameDialog(): void {
  const target = renameTarget;
  const name = renameDraft.trim();
  if (!target || !name) return;
  if (target.kind === 'model') onRenameModel(target.id, name);
  else if (target.kind === 'material') onRenameMaterial(target.id, name);
  else if (target.kind === 'texture') onRenameTexture(target.id, name);
  else onRenameParticles(target.id, name);
  renameTarget = null;
}

function renameTargetLabel(target: RenameTarget): string {
  if (target.kind === 'model') return 'model';
  if (target.kind === 'material') return 'material';
  if (target.kind === 'texture') return 'texture';
  return 'particle system';
}

function openAssetContext(event: MouseEvent, target: AssetContextTarget): void {
  event.preventDefault();
  selectedAssetKey = `${target.kind}:${target.id}`;
  contextTarget = target;
  contextPanel = 'actions';
  contextMenuPosition = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 250)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 300)),
  };
  addMenuOpen = false;
  folderContextId = null;
}

function openFolderContext(event: MouseEvent, id: AssetFolderId): void {
  event.preventDefault();
  folderContextId = id;
  folderMenuPosition = {
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 210)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 150)),
  };
  addMenuOpen = false;
  contextTarget = null;
}

function closeContext(): void {
  contextTarget = null;
  contextPanel = 'actions';
}

function beginDrag(event: DragEvent, assetId: ProjectAssetId): void {
  draggedAssetId = assetId;
  event.dataTransfer?.setData('text/plain', assetId);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function allowFolderDrop(event: DragEvent): void {
  if (!draggedAssetId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}

function dropIntoFolder(event: DragEvent, folderId: AssetFolderId | null): void {
  event.preventDefault();
  const assetId = draggedAssetId ?? event.dataTransfer?.getData('text/plain') as ProjectAssetId;
  draggedAssetId = null;
  if (assetId) onMoveAsset(assetId, folderId);
}

function moveContextAsset(folderId: AssetFolderId | null): void {
  if (contextTarget && contextTarget.kind !== 'builtin')
    onMoveAsset(contextTarget.id as ProjectAssetId, folderId);
  closeContext();
}

function contextUsageCount(): number {
  if (contextTarget?.kind === 'model') return modelUsageCount(contextTarget.id);
  if (contextTarget?.kind === 'material') return materialUsageCount(contextTarget.id);
  if (contextTarget?.kind === 'texture') return textureUsageCount(contextTarget.id);
  if (contextTarget?.kind === 'particles') return particleUsageCount(contextTarget.id);
  return 0;
}

function runContextAction(action: 'place' | 'quick-add' | 'open' | 'duplicate' | 'activate' | 'rename' | 'delete'): void {
  const target = contextTarget;
  if (!target) return;
  if (action === 'rename' && target.kind !== 'builtin') {
    openRenameDialog(target);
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
  if (event.key !== 'Escape') return;
  if (renameTarget) renameTarget = null;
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

<aside class:collapsed class="asset-browser-dock" aria-label="Project assets" style={`--asset-browser-height: ${height}px`}>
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
          <button class:active={scope === item.id} aria-pressed={scope === item.id} on:click={() => selectScope(item.id)} on:dragover={item.id === 'all' ? allowFolderDrop : undefined} on:drop={item.id === 'all' ? (event) => dropIntoFolder(event, null) : undefined}>
            <Icon name={item.icon} /><span>{item.label}</span><output>{countFor(item.id)}</output>
          </button>
        {/each}
        {#if folders.length}
          <div class="asset-folder-divider" aria-hidden="true"></div>
          {#each folders as folder (folder.id)}
            <button class:active={scope === folder.id} class="asset-user-folder" style={`--folder-depth: ${folder.depth}`} aria-pressed={scope === folder.id} on:click={() => selectScope(folder.id)} on:contextmenu={(event) => openFolderContext(event, folder.id)} on:dragover={allowFolderDrop} on:drop={(event) => dropIntoFolder(event, folder.id)}>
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
            <label class="asset-import-button"><Icon name="download" /><span>Import</span><input class="visually-hidden" type="file" multiple accept=".glb,model/gltf-binary,image/png,image/jpeg,image/webp" aria-label="Import assets" on:change={importSelectedFiles} /></label>
            <button class="asset-add-button" bind:this={addButton} aria-label="Add asset" aria-haspopup="menu" aria-expanded={addMenuOpen} on:click={toggleAddMenu}><Icon name="plus" /><span>Add</span><Icon name="chevron-down" /></button>
          </div>
        </div>
        <p class="visually-hidden" aria-live="polite">{resultCount} matching assets</p>

        <div class="asset-browser-scroll" role="list" aria-label="Project asset files">
          {#each visibleFolders as folder (folder.id)}
            <article class:selected={selectedAssetKey === `folder:${folder.id}`} class="asset-tile folder-tile" role="listitem" data-asset-kind="folder" on:contextmenu={(event) => openFolderContext(event, folder.id)} on:dragover={allowFolderDrop} on:drop={(event) => dropIntoFolder(event, folder.id)}>
              <button class="asset-tile-primary" aria-label={`Select folder ${folder.name}`} aria-pressed={selectedAssetKey === `folder:${folder.id}`} title="Double-click to open" on:click={() => (selectedAssetKey = `folder:${folder.id}`)} on:dblclick={() => selectScope(folder.id)} on:keydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); selectScope(folder.id); } }}><span class="asset-tile-icon folder"><Icon name="folder" /></span><strong>{folder.name}</strong><span>{folderCount(folder.id)} items</span></button>
            </article>
          {/each}

          {#each builtinMeshes as kind (kind)}
            <article class:selected={selectedAssetKey === `builtin:${kind}`} class="asset-tile" role="listitem" data-asset-kind="builtin" data-builtin-mesh={kind} on:contextmenu={(event) => openAssetContext(event, { kind: 'builtin', id: kind, name: BUILTIN_MESH_DESCRIPTORS[kind].name })}>
              <button class="asset-tile-primary" aria-label={`Select built-in ${BUILTIN_MESH_DESCRIPTORS[kind].name}`} aria-pressed={selectedAssetKey === `builtin:${kind}`} title={`Double-click to add ${BUILTIN_MESH_DESCRIPTORS[kind].name} at the scene origin`} on:click={() => (selectedAssetKey = `builtin:${kind}`)} on:dblclick={() => onQuickAddBuiltinMesh(kind)} on:keydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onQuickAddBuiltinMesh(kind); } }}><span class={`asset-tile-icon builtin ${kind}`}><Icon name={kind === 'cube' ? 'box' : kind === 'sphere' ? 'circle' : 'cylinder'} /></span><strong>{BUILTIN_MESH_DESCRIPTORS[kind].name}</strong><span>{builtinUsageCount(kind)} placed</span></button>
            </article>
          {/each}

          {#each modelAssets as asset (asset.id)}
            <article class:selected={selectedAssetKey === `model:${asset.id}`} class="asset-tile" role="listitem" draggable="true" data-asset-kind="model" data-model-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, asset.id)} on:dragend={() => (draggedAssetId = null)} on:contextmenu={(event) => openAssetContext(event, { kind: 'model', id: asset.id, name: asset.name })}>
              <button class="asset-tile-primary" aria-label={`Select model ${asset.name}`} aria-pressed={selectedAssetKey === `model:${asset.id}`} title={`Double-click to add ${asset.name} at the scene origin`} on:click={() => (selectedAssetKey = `model:${asset.id}`)} on:dblclick={() => onQuickAddModel(asset.id)} on:keydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onQuickAddModel(asset.id); } }}><span class="asset-tile-icon"><Icon name="box" /></span><strong>{asset.name}</strong><span>{modelUsageCount(asset.id)} placed</span></button>
            </article>
          {/each}

          {#each materialAssets as asset (asset.id)}
            <article class:selected={selectedAssetKey === `material:${asset.id}`} class="asset-tile" role="listitem" draggable="true" data-asset-kind="material" data-material-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, asset.id)} on:dragend={() => (draggedAssetId = null)} on:contextmenu={(event) => openAssetContext(event, { kind: 'material', id: asset.id, name: asset.name })}>
              <button class="asset-tile-primary" aria-label={`Select material ${asset.name}`} aria-pressed={selectedAssetKey === `material:${asset.id}`} title={`Double-click to open ${asset.name}`} on:click={() => (selectedAssetKey = `material:${asset.id}`)} on:dblclick={() => onOpenMaterial(asset.id)} on:keydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onOpenMaterial(asset.id); } }}><span class="asset-tile-icon material"><Icon name="material" /></span><strong>{asset.name}</strong><span>{materialSurfaceLabel(asset)} · {materialUsageCount(asset.id)} slots</span></button>
            </article>
          {/each}

          {#each textureAssets as asset (asset.id)}
            <article class:selected={selectedAssetKey === `texture:${asset.id}`} class="asset-tile" role="listitem" draggable="true" data-asset-kind="texture" data-texture-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, asset.id)} on:dragend={() => (draggedAssetId = null)} on:contextmenu={(event) => openAssetContext(event, { kind: 'texture', id: asset.id, name: asset.name })}><button class="asset-tile-primary" aria-label={`Select texture ${asset.name}`} aria-pressed={selectedAssetKey === `texture:${asset.id}`} title="Select this texture" on:click={() => (selectedAssetKey = `texture:${asset.id}`)}><span class="asset-tile-icon texture"><Icon name="image" /></span><strong>{asset.name}</strong><span>{asset.width} × {asset.height}</span></button></article>
          {/each}

          {#each particleAssets as asset (asset.id)}
            <article class:active={scatter.activeAssetId === asset.id} class:selected={selectedAssetKey === `particles:${asset.id}`} class="asset-tile" role="listitem" draggable="true" data-asset-kind="particles" data-particle-asset-id={asset.id} on:dragstart={(event) => beginDrag(event, asset.id)} on:dragend={() => (draggedAssetId = null)} on:contextmenu={(event) => openAssetContext(event, { kind: 'particles', id: asset.id, name: asset.name })}>
              <button class="asset-tile-primary" aria-label={`Select particle system ${asset.name}`} aria-pressed={selectedAssetKey === `particles:${asset.id}`} title={`Double-click to open ${asset.name}`} on:click={() => (selectedAssetKey = `particles:${asset.id}`)} on:dblclick={() => onOpenParticles(asset.id)} on:keydown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onOpenParticles(asset.id); } }}><span class="asset-tile-icon particles"><Icon name="particles" /></span><strong>{asset.name}</strong><span>{scatter.activeAssetId === asset.id ? 'In scene' : `${asset.graph.nodes.length} nodes`}</span></button>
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
      <button role="menuitem" on:click={() => openFolderDialog('create')}><Icon name="folder" /><span><strong>Folder</strong><small>Organize project assets</small></span></button>
      <button role="menuitem" aria-haspopup="menu" on:click={() => (addPanel = 'material')}><Icon name="material" /><span><strong>Material</strong><small>Create an IBR material</small></span><Icon name="chevron-right" /></button>
      <button role="menuitem" aria-haspopup="menu" on:click={() => (addPanel = 'mesh')}><Icon name="box" /><span><strong>Mesh</strong><small>Add a built-in primitive</small></span><Icon name="chevron-right" /></button>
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
        <button role="menuitem" on:click={() => moveContextAsset(folder.id)}><Icon name="folder" /><span><strong>{folder.name}</strong></span></button>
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
      {#if contextTarget.kind !== 'builtin'}
        <button role="menuitem" on:click={() => runContextAction('rename')}><Icon name="edit" /><span><strong>Rename</strong></span></button>
        <button role="menuitem" on:click={() => (contextPanel = 'move')}><Icon name="folder" /><span><strong>Move to folder</strong></span><Icon name="chevron-right" /></button>
      {/if}
      {#if contextTarget.kind === 'model'}
        <button role="menuitem" disabled={contextUsageCount() > 0} on:click={() => runContextAction('delete')}><Icon name="trash" /><span><strong>Delete</strong><small>{contextUsageCount() > 0 ? `Used by ${contextUsageCount()} scene ${contextUsageCount() === 1 ? 'object' : 'objects'}` : 'Remove imported model'}</small></span></button>
      {:else if contextTarget.kind === 'material'}
        <button role="menuitem" disabled={contextUsageCount() > 0 || Object.keys(materials.assets).length <= 1} on:click={() => runContextAction('delete')}><Icon name="trash" /><span><strong>Delete</strong><small>{contextUsageCount() > 0 ? `Assigned to ${contextUsageCount()} ${contextUsageCount() === 1 ? 'slot' : 'slots'}` : Object.keys(materials.assets).length <= 1 ? 'Keep at least one material' : 'Remove material'}</small></span></button>
      {:else if contextTarget.kind === 'texture'}
        <button role="menuitem" disabled={contextUsageCount() > 0} on:click={() => runContextAction('delete')}><Icon name="trash" /><span><strong>Delete</strong><small>{contextUsageCount() > 0 ? `Used by ${contextUsageCount()} ${contextUsageCount() === 1 ? 'asset' : 'assets'}` : 'Remove texture'}</small></span></button>
      {:else if contextTarget.kind === 'particles'}
        <button role="menuitem" disabled={particleUsageCount(contextTarget.id) > 0 || Object.keys(scatter.assets).length <= 1} on:click={() => runContextAction('delete')}><Icon name="trash" /><span><strong>Delete</strong><small>{particleUsageCount(contextTarget.id) > 0 ? 'Choose another system for the scene first' : Object.keys(scatter.assets).length <= 1 ? 'Keep at least one particle system' : 'Remove particle system'}</small></span></button>
      {/if}
    {/if}
  </div>
{/if}

{#if folderContextId}
  <div class="editor-context-menu asset-folder-context-menu" role="menu" aria-label={`${assetLibrary.folders[folderContextId]?.name ?? 'Folder'} actions`} style={`left: ${folderMenuPosition.x}px; top: ${folderMenuPosition.y}px`}>
    <button role="menuitem" on:click={() => openFolderDialog('rename', folderContextId)}><Icon name="folder" /><span><strong>Rename folder</strong></span></button>
    <button role="menuitem" disabled={!assetFolderIsEmpty(assetLibrary, folderContextId)} on:click={() => { onDeleteFolder(folderContextId!); if (scope === folderContextId) selectScope('all'); folderContextId = null; }}><Icon name="trash" /><span><strong>Delete folder</strong><small>{assetFolderIsEmpty(assetLibrary, folderContextId) ? 'Remove this empty folder' : 'Folder must be empty'}</small></span></button>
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

{#if renameTarget}
  <div class="asset-folder-dialog-backdrop" role="presentation" on:pointerdown={(event) => { if (event.target === event.currentTarget) renameTarget = null; }}>
    <div class="asset-folder-dialog" role="dialog" aria-modal="true" aria-labelledby="asset-rename-dialog-title">
      <form on:submit|preventDefault={submitRenameDialog}>
        <h2 id="asset-rename-dialog-title">Rename {renameTargetLabel(renameTarget)}</h2>
        <label><span>Name</span><input bind:this={renameInput} bind:value={renameDraft} aria-label="Asset name" /></label>
        <nav><button type="button" on:click={() => (renameTarget = null)}>Cancel</button><button class="primary" type="submit" disabled={!renameDraft.trim()}>Rename</button></nav>
      </form>
    </div>
  </div>
{/if}
