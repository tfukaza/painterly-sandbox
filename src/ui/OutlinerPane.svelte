<script lang="ts">
import type { MaterialAssetId, ModelAssetId, ScatterAssetId, SceneObjectId } from '../project/ids.js';
import {
  type ProjectSceneObjectV1,
  type ProjectSceneV1,
  type ProjectModelsV1,
  type ProjectMaterialsV1,
  type ProjectScatterV1,
} from '../project/types.js';
import { childObjectIds } from '../project/scene-operations.js';
import {
  TERRAIN_SELECTION_ID,
  type AuthoringWorkspace,
  type BrowserScope,
  type WorkspaceSelectionId,
} from './workspace/store.js';
import { IBR_SURFACE_DESCRIPTORS } from '../materials/ibr/presets.js';
import { IBR_SURFACE_KINDS, type IbrSurfaceKind } from '../materials/ibr/types.js';

interface OutlinerRow {
  object: ProjectSceneObjectV1;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

export let scene: ProjectSceneV1;
export let models: ProjectModelsV1;
export let materials: ProjectMaterialsV1;
export let scatter: ProjectScatterV1;
export let scope: BrowserScope = 'scene';
export let workspace: AuthoringWorkspace = 'build';
export let onScope: (scope: BrowserScope) => void;
export let selectedIds: readonly WorkspaceSelectionId[] = [];
export let onSelect: (id: WorkspaceSelectionId, event: MouseEvent) => void;
export let onVisibility: (id: SceneObjectId, visible: boolean) => void;
export let onDuplicate: () => void;
export let onDelete: () => void;
export let onGroup: () => void;
export let onUngroup: () => void;
export let onMove: (direction: -1 | 1) => void;
export let onReparent: (parentId: SceneObjectId | null) => void;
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
export let onRenameScatter: (assetId: ScatterAssetId, name: string) => void;
export let onDeleteScatter: (assetId: ScatterAssetId) => void;

let collapsedIds = new Set<SceneObjectId>();
let assetQuery = '';

function flattenScene(value: ProjectSceneV1): OutlinerRow[] {
  const rows: OutlinerRow[] = [];
  const seen = new Set<SceneObjectId>();
  const visit = (id: SceneObjectId, depth: number): void => {
    if (seen.has(id)) return;
    const object = value.objects[id];
    if (!object) return;
    seen.add(id);
    const children = childObjectIds(value, id);
    const expanded = !collapsedIds.has(id);
    rows.push({ object, depth, hasChildren: children.length > 0, expanded });
    if (expanded) for (const child of children) visit(child, depth + 1);
  };
  for (const id of childObjectIds(value, null)) visit(id, 0);
  for (const object of Object.values(value.objects)) visit(object.id, 0);
  return rows;
}

function toggleExpanded(id: SceneObjectId): void {
  const next = new Set(collapsedIds);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsedIds = next;
}

function objectKind(object: ProjectSceneObjectV1): string {
  if (object.source.kind === 'group') return 'group';
  return object.source.kind === 'builtin' ? object.source.builtin : 'model';
}

function importSelectedFile(event: Event): void {
  const input = event.currentTarget as HTMLInputElement;
  const files = [...(input.files ?? [])];
  if (files.length) void onImportModels(files);
  input.value = '';
}

$: rows = flattenScene(scene);
$: activeId = selectedIds.at(-1);
$: activeObject = activeId?.startsWith('object:')
  ? scene.objects[activeId]
  : undefined;
$: canUngroup = activeObject?.source.kind === 'group';
$: normalizedAssetQuery = assetQuery.trim().toLocaleLowerCase();
$: modelAssets = Object.values(models.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedAssetQuery)).sort((left, right) =>
  left.name.localeCompare(right.name),
);
$: materialAssets = Object.values(materials.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedAssetQuery)).sort((left, right) =>
  left.name.localeCompare(right.name),
);
$: scatterAssets = Object.values(scatter.assets).filter((asset) => asset.name.toLocaleLowerCase().includes(normalizedAssetQuery)).sort((left, right) => left.name.localeCompare(right.name));

function modelUsageCount(id: ModelAssetId): number {
  return Object.values(scene.objects).filter(
    (object) => object.source.kind === 'model' && object.source.assetId === id,
  ).length;
}

function materialUsageCount(id: MaterialAssetId): number {
  return Object.values(scene.objects).reduce(
    (count, object) => count + object.materialSlots.filter((slot) => slot.materialId === id).length,
    0,
  );
}
</script>

<aside class="editor-panel outliner-pane" aria-label="Outliner" data-browser-scope={scope}>
  <header class="editor-panel-header">
    <div>
      <span>{scope === 'scene' ? 'Build' : 'Project'}</span>
      <h2>{scope === 'scene' ? 'Scene' : 'Assets'}</h2>
    </div>
    <div class="browser-scope-tabs" role="tablist" aria-label="Browser scope">
      <button class:active={scope === 'scene'} role="tab" aria-selected={scope === 'scene'} on:click={() => onScope('scene')}>Scene</button>
      <button class:active={scope === 'assets'} role="tab" aria-selected={scope === 'assets'} on:click={() => onScope('assets')}>Assets</button>
    </div>
  </header>

  {#if scope === 'assets'}
    <label class="asset-search"><span class="visually-hidden">Search assets</span><input type="search" placeholder="Search assets" aria-label="Search assets" bind:value={assetQuery} /></label>
  {/if}

  {#if scope === 'assets' && (workspace === 'build' || workspace === 'scatter')}
  <section class="model-library scatter-library" aria-label="Scatter asset library">
    <header>
      <div><span>Assets</span><h3>Scatter</h3></div>
      <button aria-label="Create scatter asset" on:click={onCreateScatter}>＋ Scatter</button>
    </header>
    <div class="model-asset-list" role="list">
      {#each scatterAssets as asset (asset.id)}
        <div class:active={scatter.activeAssetId === asset.id} class="model-asset-row scatter-asset-row" role="listitem" data-scatter-asset-id={asset.id}>
          <input aria-label="Scatter asset name" value={asset.name} on:change={(event) => onRenameScatter(asset.id, event.currentTarget.value)} />
          <span>{asset.graph.nodes.length} nodes</span>
          <nav>
            <button aria-label={`Open scatter ${asset.name}`} on:click={() => onOpenScatter(asset.id)}>Open</button>
            <button aria-label={`Use scatter ${asset.name} in scene`} disabled={scatter.activeAssetId === asset.id} on:click={() => onActivateScatter(asset.id)}>{scatter.activeAssetId === asset.id ? 'In scene' : 'Use'}</button>
            <button aria-label={`Duplicate scatter ${asset.name}`} on:click={() => onDuplicateScatter(asset.id)}>⧉</button>
            <button aria-label={`Delete scatter ${asset.name}`} disabled={Object.keys(scatter.assets).length <= 1} on:click={() => onDeleteScatter(asset.id)}>−</button>
          </nav>
        </div>
      {/each}
    </div>
  </section>
  {/if}

  {#if scope === 'scene'}
  <div class="outliner-actions" aria-label="Scene object actions">
    <button disabled={!activeObject} aria-label="Duplicate selection" title="Duplicate (Ctrl/Cmd+D)" on:click={onDuplicate}>⧉</button>
    <button disabled={!activeObject} aria-label="Delete selection" title="Delete" on:click={onDelete}>−</button>
    <button disabled={!activeObject} aria-label="Group selection" title="Group (Ctrl/Cmd+G)" on:click={onGroup}>G</button>
    <button disabled={!canUngroup} aria-label="Ungroup selection" on:click={onUngroup}>U</button>
    <button disabled={!activeObject} aria-label="Move object up" on:click={() => onMove(-1)}>↑</button>
    <button disabled={!activeObject} aria-label="Move object down" on:click={() => onMove(1)}>↓</button>
  </div>
  {/if}

  {#if scope === 'assets' && workspace === 'build'}
  <section class="model-library" aria-label="Model asset library">
    <header>
      <div>
        <span>Assets</span>
        <h3>Models</h3>
      </div>
      <label class="model-import-button">
        Import GLB
        <input
          class="visually-hidden"
          type="file"
          multiple
          accept=".glb,model/gltf-binary"
          aria-label="Import GLB models"
          on:change={importSelectedFile}
        />
      </label>
    </header>
    {#if modelAssets.length === 0}
      <p class="model-library-empty">Import a GLB to add reusable model assets.</p>
    {:else}
      <div class="model-asset-list" role="list">
        {#each modelAssets as asset (asset.id)}
          <div class="model-asset-row" role="listitem" data-model-asset-id={asset.id}>
            <div>
              <strong>{asset.name}</strong>
              <span>{(asset.byteLength / 1024).toFixed(1)} KB · {modelUsageCount(asset.id)} placed</span>
            </div>
            <nav>
              <button aria-label={`Quick add model ${asset.name}`} on:click={() => onQuickAddModel(asset.id)}>Add</button>
              <button aria-label={`Place model ${asset.name}`} on:click={() => onAddModel(asset.id)}>Place</button>
              <button aria-label={`Delete model ${asset.name}`} disabled={modelUsageCount(asset.id) > 0} title={modelUsageCount(asset.id) > 0 ? 'Delete placed objects first' : `Delete ${asset.name}`} on:click={() => onDeleteModel(asset.id)}>−</button>
            </nav>
          </div>
        {/each}
      </div>
    {/if}
  </section>
  {/if}

  {#if scope === 'assets' && (workspace === 'build' || workspace === 'materials')}
  <section class="model-library material-library" aria-label="Material asset library">
    <header>
      <div><span>Assets</span><h3>Materials</h3></div>
      <div class="material-create-actions">
        {#each IBR_SURFACE_KINDS as kind}
          <button aria-label={`Create ${IBR_SURFACE_DESCRIPTORS[kind].label} material`} on:click={() => onCreateMaterial(kind)}>＋ {IBR_SURFACE_DESCRIPTORS[kind].shortLabel}</button>
        {/each}
      </div>
    </header>
    <div class="model-asset-list" role="list">
      {#each materialAssets as asset (asset.id)}
        <div class="model-asset-row" role="listitem" data-material-asset-id={asset.id}>
          <div><strong>{asset.name}</strong><span>{asset.graph.nodes.length} nodes · {materialUsageCount(asset.id)} slots</span></div>
          <nav>
            <button aria-label={`Open material ${asset.name}`} on:click={() => onOpenMaterial(asset.id)}>Open</button>
            <button aria-label={`Duplicate material ${asset.name}`} on:click={() => onDuplicateMaterial(asset.id)}>⧉</button>
          </nav>
        </div>
      {/each}
    </div>
  </section>
  {/if}

  {#if scope === 'assets' && workspace === 'output'}
    <div class="model-library-empty"><strong>Output uses named cameras.</strong><p>Camera and render controls are in the Output inspector.</p></div>
  {/if}

  {#if scope === 'scene'}
  <div
    class="outliner-tree"
    role="tree"
    tabindex="-1"
    aria-label="Scene hierarchy"
    aria-multiselectable="true"
    on:dragover={(event) => event.preventDefault()}
    on:drop={(event) => {
      event.preventDefault();
      onReparent(null);
    }}
  >
    <button
      class:selected={selectedIds.includes(TERRAIN_SELECTION_ID)}
      class="outliner-row terrain-row"
      role="treeitem"
      aria-label="Terrain"
      aria-selected={selectedIds.includes(TERRAIN_SELECTION_ID)}
      on:click={(event) => onSelect(TERRAIN_SELECTION_ID, event)}
    >
      <span class="outliner-disclosure" aria-hidden="true">◇</span>
      <span class="outliner-name">Terrain</span>
      <span class="outliner-kind">heightfield</span>
    </button>

    {#each rows as row (row.object.id)}
      <div
        class:selected={selectedIds.includes(row.object.id)}
        class:muted={!row.object.visible}
        class="outliner-row"
        role="treeitem"
        aria-label={row.object.name}
        data-scene-object-id={row.object.id}
        aria-level={row.depth + 1}
        aria-expanded={row.hasChildren ? row.expanded : undefined}
        aria-selected={selectedIds.includes(row.object.id)}
        style={`--outliner-depth: ${row.depth}`}
        draggable="true"
        on:dragstart={(event) => {
          event.dataTransfer?.setData('text/plain', row.object.id);
          if (!selectedIds.includes(row.object.id))
            onSelect(row.object.id, event as unknown as MouseEvent);
        }}
        on:dragover={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        on:drop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onReparent(row.object.id);
        }}
        on:click={(event) => onSelect(row.object.id, event)}
        on:keydown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onSelect(row.object.id, event as unknown as MouseEvent);
        }}
        tabindex="0"
      >
        <button
          class="outliner-disclosure"
          disabled={!row.hasChildren}
          aria-label={`${row.expanded ? 'Collapse' : 'Expand'} ${row.object.name}`}
          on:click|stopPropagation={() => toggleExpanded(row.object.id)}
        >{row.hasChildren ? (row.expanded ? '▾' : '▸') : '◇'}</button>
        <span class="outliner-name">{row.object.name}</span>
        <span class="outliner-kind">{objectKind(row.object)}</span>
        <button
          class="outliner-visibility"
          class:active={row.object.visible}
          aria-label={`${row.object.visible ? 'Hide' : 'Show'} ${row.object.name}`}
          aria-pressed={row.object.visible}
          title={`${row.object.visible ? 'Hide' : 'Show'} ${row.object.name}`}
          on:click|stopPropagation={() => onVisibility(row.object.id, !row.object.visible)}
        >{row.object.visible ? '●' : '○'}</button>
      </div>
    {/each}
  </div>
  {/if}
</aside>
