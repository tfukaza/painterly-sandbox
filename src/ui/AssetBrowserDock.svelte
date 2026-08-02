<script lang="ts">
import type { MaterialAssetId, ModelAssetId, ScatterAssetId } from '../project/ids.js';
import type {
  ProjectMaterialsV1,
  ProjectModelsV1,
  ProjectSceneV1,
  ProjectScatterV1,
  ProjectTexturesV1,
} from '../project/types.js';
import { IBR_SURFACE_DESCRIPTORS } from '../materials/ibr/presets.js';
import { IBR_SURFACE_KINDS, type IbrSurfaceKind } from '../materials/ibr/types.js';
import Icon, { type IconName } from './Icon.svelte';

type AssetCategory = 'all' | 'models' | 'materials' | 'textures' | 'scatter';

export let scene: ProjectSceneV1;
export let models: ProjectModelsV1;
export let materials: ProjectMaterialsV1;
export let textures: ProjectTexturesV1;
export let scatter: ProjectScatterV1;
export let collapsed = false;
export let height = 232;
export let onCollapsed: (collapsed: boolean) => void;
export let onHeight: (height: number) => void;
export let onImportModels: (files: readonly File[]) => void | Promise<void>;
export let onAddModel: (assetId: ModelAssetId) => void;
export let onQuickAddModel: (assetId: ModelAssetId) => void;
export let onDeleteModel: (assetId: ModelAssetId) => void;
export let onCreateMaterial: (kind: IbrSurfaceKind) => void;
export let onOpenMaterial: (assetId: MaterialAssetId) => void;
export let onDuplicateMaterial: (assetId: MaterialAssetId) => void;
export let onCreateScatter: () => void;
export let onOpenScatter: (assetId: ScatterAssetId) => void;
export let onActivateScatter: (assetId: ScatterAssetId) => void;
export let onDuplicateScatter: (assetId: ScatterAssetId) => void;
export let onDeleteScatter: (assetId: ScatterAssetId) => void;

let category: AssetCategory = 'all';
let query = '';
let materialMenuOpen = false;
let materialMenuButton: HTMLButtonElement;
let materialMenuPosition = { x: 0, y: 0 };

const categories: { id: AssetCategory; label: string; icon: IconName }[] = [
  { id: 'all', label: 'All assets', icon: 'folder-open' },
  { id: 'models', label: 'Models', icon: 'box' },
  { id: 'materials', label: 'Materials', icon: 'material' },
  { id: 'textures', label: 'Textures', icon: 'image' },
  { id: 'scatter', label: 'Scatter', icon: 'scatter' },
];

$: normalizedQuery = query.trim().toLocaleLowerCase();
$: modelAssets = Object.values(models.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedQuery)).sort((a, b) => a.name.localeCompare(b.name));
$: materialAssets = Object.values(materials.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedQuery)).sort((a, b) => a.name.localeCompare(b.name));
$: textureAssets = Object.values(textures.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedQuery)).sort((a, b) => a.name.localeCompare(b.name));
$: scatterAssets = Object.values(scatter.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedQuery)).sort((a, b) => a.name.localeCompare(b.name));
$: resultCount = (category === 'all' || category === 'models' ? modelAssets.length : 0)
  + (category === 'all' || category === 'materials' ? materialAssets.length : 0)
  + (category === 'all' || category === 'textures' ? textureAssets.length : 0)
  + (category === 'all' || category === 'scatter' ? scatterAssets.length : 0);

function countFor(id: AssetCategory): number {
  if (id === 'models') return Object.keys(models.assets).length;
  if (id === 'materials') return Object.keys(materials.assets).length;
  if (id === 'textures') return Object.keys(textures.assets).length;
  if (id === 'scatter') return Object.keys(scatter.assets).length;
  return Object.keys(models.assets).length + Object.keys(materials.assets).length + Object.keys(textures.assets).length + Object.keys(scatter.assets).length;
}

function modelUsageCount(id: ModelAssetId): number {
  return Object.values(scene.objects).filter((object) => object.source.kind === 'model' && object.source.assetId === id).length;
}

function materialUsageCount(id: MaterialAssetId): number {
  return Object.values(scene.objects).reduce((count, object) => count + object.materialSlots.filter((slot) => slot.materialId === id).length, 0);
}

function materialSurfaceLabel(asset: ProjectMaterialsV1['assets'][string]): string {
  const output = asset.graph.nodes.find((node) => node.kind === 'surface-output');
  return output?.kind === 'surface-output'
    ? IBR_SURFACE_DESCRIPTORS[output.surface].shortLabel
    : 'IBR';
}

function toggleMaterialMenu(): void {
  if (materialMenuOpen) {
    materialMenuOpen = false;
    return;
  }
  const bounds = materialMenuButton.getBoundingClientRect();
  materialMenuPosition = {
    x: Math.max(8, Math.min(bounds.left, window.innerWidth - 268)),
    y: Math.max(8, bounds.top - 248),
  };
  materialMenuOpen = true;
}

function createMaterial(kind: IbrSurfaceKind): void {
  materialMenuOpen = false;
  onCreateMaterial(kind);
}

function handleMaterialMenuPointerDown(event: PointerEvent): void {
  if (!materialMenuOpen) return;
  const path = event.composedPath();
  if (path.includes(materialMenuButton)) return;
  if (event.target instanceof Element && event.target.closest('.asset-material-menu')) return;
  materialMenuOpen = false;
}

function handleMaterialMenuKeydown(event: KeyboardEvent): void {
  if (!materialMenuOpen || event.key !== 'Escape') return;
  event.preventDefault();
  materialMenuOpen = false;
  materialMenuButton.focus();
}

function importSelectedFile(event: Event): void {
  const input = event.currentTarget as HTMLInputElement;
  const files = [...(input.files ?? [])];
  if (files.length) void onImportModels(files);
  input.value = '';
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
</script>

<svelte:window on:pointerdown={handleMaterialMenuPointerDown} on:keydown={handleMaterialMenuKeydown} />

<aside
  class:collapsed
  class="asset-browser-dock"
  aria-label="Project assets"
  style={`--asset-browser-height: ${height}px`}
>
  <button class="asset-browser-resizer" aria-label="Resize project assets" on:pointerdown={startResize}></button>
  <header class="asset-browser-header">
    <div class="asset-browser-title">
      <Icon name="folder-open" />
      <h2>Project assets</h2>
      <span>{countFor('all')}</span>
    </div>
    {#if !collapsed}
      <label class="asset-browser-search">
        <span class="visually-hidden">Search project assets</span>
        <input type="search" placeholder="Search assets…" aria-label="Search assets" bind:value={query} />
      </label>
    {/if}
    <button
      class="icon-button compact"
      aria-label={collapsed ? 'Expand project assets' : 'Collapse project assets'}
      title={collapsed ? 'Expand project assets' : 'Collapse project assets'}
      aria-expanded={!collapsed}
      on:click={() => onCollapsed(!collapsed)}
    ><Icon name={collapsed ? 'chevron-up' : 'chevron-down'} /></button>
  </header>

  {#if !collapsed}
    <div class="asset-browser-body">
      <nav class="asset-folder-tree" aria-label="Asset folders">
        {#each categories as item}
          <button class:active={category === item.id} aria-pressed={category === item.id} on:click={() => (category = item.id)}>
            <Icon name={item.icon} /><span>{item.label}</span><output>{countFor(item.id)}</output>
          </button>
        {/each}
      </nav>

      <div class="asset-browser-content">
        <div class="asset-browser-toolbar">
          <div class="asset-browser-path"><Icon name="folder-open" /><span>Assets</span>{#if category !== 'all'}<Icon name="chevron-right" /><strong>{categories.find((item) => item.id === category)?.label}</strong>{/if}<output>{resultCount} items</output></div>
          <div class="asset-browser-create-actions" aria-label="Asset creation actions">
            {#if category === 'all' || category === 'models'}
              <label class="model-import-button"><Icon name="download" /><span>Import model</span><input class="visually-hidden" type="file" multiple accept=".glb,model/gltf-binary" aria-label="Import GLB models" on:change={importSelectedFile} /></label>
            {/if}
            {#if category === 'all' || category === 'materials'}
              <button bind:this={materialMenuButton} aria-label="New material" aria-haspopup="menu" aria-expanded={materialMenuOpen} on:click={toggleMaterialMenu}><Icon name="plus" /><span>New material</span></button>
            {/if}
            {#if category === 'all' || category === 'scatter'}
              <button aria-label="Create scatter asset" on:click={onCreateScatter}><Icon name="plus" /><span>Scatter</span></button>
            {/if}
          </div>
        </div>
        <p class="visually-hidden" aria-live="polite">{resultCount} matching assets</p>

        <div class="asset-browser-scroll" role="list" aria-label="Project asset files">
          {#if category === 'all' || category === 'models'}
            {#each modelAssets as asset (asset.id)}
              <article class="asset-tile" role="listitem" data-asset-kind="model" data-model-asset-id={asset.id}>
                <button class="asset-tile-primary" aria-label={`Quick add model ${asset.name}`} title={`Add ${asset.name} at the scene origin`} on:click={() => onQuickAddModel(asset.id)}><span class="asset-tile-icon"><Icon name="box" /></span><strong>{asset.name}</strong><span>{modelUsageCount(asset.id)} placed</span></button>
                <nav aria-label={`${asset.name} actions`}><button class="icon-button compact" aria-label={`Place model ${asset.name}`} title={`Place ${asset.name} interactively`} on:click={() => onAddModel(asset.id)}><Icon name="plus" /></button><button class="icon-button compact" aria-label={`Delete model ${asset.name}`} disabled={modelUsageCount(asset.id) > 0} title={modelUsageCount(asset.id) > 0 ? 'Remove every placed instance before deleting this asset' : `Delete ${asset.name}`} on:click={() => onDeleteModel(asset.id)}><Icon name="trash" /></button></nav>
              </article>
            {/each}
          {/if}

          {#if category === 'all' || category === 'materials'}
            {#each materialAssets as asset (asset.id)}
              <article class="asset-tile" role="listitem" data-asset-kind="material" data-material-asset-id={asset.id}>
                <button class="asset-tile-primary" aria-label={`Open material ${asset.name}`} title={`Open ${asset.name}`} on:click={() => onOpenMaterial(asset.id)}><span class="asset-tile-icon material"><Icon name="material" /></span><strong>{asset.name}</strong><span>{materialSurfaceLabel(asset)} · {materialUsageCount(asset.id)} slots</span></button>
                <nav aria-label={`${asset.name} actions`}><button class="icon-button compact" aria-label={`Duplicate material ${asset.name}`} title={`Duplicate ${asset.name}`} on:click={() => onDuplicateMaterial(asset.id)}><Icon name="copy" /></button></nav>
              </article>
            {/each}
          {/if}

          {#if category === 'all' || category === 'textures'}
            {#each textureAssets as asset (asset.id)}
              <article class="asset-tile" role="listitem" data-asset-kind="texture" data-texture-asset-id={asset.id}><div class="asset-tile-primary static"><span class="asset-tile-icon texture"><Icon name="image" /></span><strong>{asset.name}</strong><span>{asset.width} × {asset.height}</span></div></article>
            {/each}
          {/if}

          {#if category === 'all' || category === 'scatter'}
            {#each scatterAssets as asset (asset.id)}
              <article class:active={scatter.activeAssetId === asset.id} class="asset-tile" role="listitem" data-asset-kind="scatter" data-scatter-asset-id={asset.id}>
                <button class="asset-tile-primary" aria-label={`Open scatter ${asset.name}`} title={`Open ${asset.name}`} on:click={() => onOpenScatter(asset.id)}><span class="asset-tile-icon scatter"><Icon name="scatter" /></span><strong>{asset.name}</strong><span>{scatter.activeAssetId === asset.id ? 'In scene' : `${asset.graph.nodes.length} nodes`}</span></button>
                <nav aria-label={`${asset.name} actions`}><button class="icon-button compact" aria-label={`Use scatter ${asset.name} in scene`} disabled={scatter.activeAssetId === asset.id} on:click={() => onActivateScatter(asset.id)}><Icon name="scatter" /></button><button class="icon-button compact" aria-label={`Duplicate scatter ${asset.name}`} on:click={() => onDuplicateScatter(asset.id)}><Icon name="copy" /></button><button class="icon-button compact" aria-label={`Delete scatter ${asset.name}`} disabled={Object.keys(scatter.assets).length <= 1} on:click={() => onDeleteScatter(asset.id)}><Icon name="trash" /></button></nav>
              </article>
            {/each}
          {/if}

          {#if resultCount === 0}
            <p class="asset-browser-empty">{normalizedQuery ? 'No assets match this search.' : category === 'models' ? 'Import a GLB to add a model.' : category === 'textures' ? 'Textures imported in a material graph appear here.' : 'This folder is empty.'}</p>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</aside>

{#if materialMenuOpen}
  <div
    class="editor-context-menu asset-material-menu"
    role="menu"
    aria-label="New material type"
    style={`left: ${materialMenuPosition.x}px; top: ${materialMenuPosition.y}px`}
  >
    {#each IBR_SURFACE_KINDS as kind}
      <button role="menuitem" aria-label={`Create ${IBR_SURFACE_DESCRIPTORS[kind].label} material`} on:click={() => createMaterial(kind)}>
        <Icon name="material" />
        <span><strong>{IBR_SURFACE_DESCRIPTORS[kind].label}</strong><small>{IBR_SURFACE_DESCRIPTORS[kind].description}</small></span>
      </button>
    {/each}
  </div>
{/if}
