<script lang="ts">
import { Camera, Engine } from '@snap-engine/asset-base-svelte';
import { ControlledGraph, Select } from '@snap-engine/snapline-svelte';
import { getSelectedNodes, type LineChangeRequest } from '@snap-engine/snapline';
import type { Engine as CoreEngine } from '@snap-engine/core';
import type { MaterialAssetId } from '../../project/ids.js';
import { materialReferences } from '../../project/references.js';
import { project, mutateProjectSlice } from '../../project/store.js';
import { projectChange } from '../../project/change.js';
import { createTextureAssetFromFile } from '../../project/texture-assets.js';
import {
  addMaterialNode,
  applyMaterialLineChange,
  duplicateMaterialAsset,
  deleteMaterialAsset,
  removeMaterialNode,
  renameMaterialAsset,
} from '../../materials/store.js';
import type { MaterialNodeKind } from '../../materials/graph.js';
import MaterialNode from './MaterialNode.svelte';
import Icon from '../Icon.svelte';

let { assetId, onOpenMaterial, onDeleted }: {
  assetId: MaterialAssetId;
  onOpenMaterial: (id: MaterialAssetId) => void;
  onDeleted: () => void;
} = $props();

let snapEngine: CoreEngine | null = $state(null);
let cameraCtl: { getCameraCenterPosition(): { x: number; y: number } } | null = $state(null);
let addMenuOpen = $state(false);
let textureStatus = $state('Import texture');
let deleteOpen = $state(false);
let replacementId = $state('');

const asset = $derived($project.materials.assets[assetId]);
const lines = $derived((asset?.graph.edges ?? []).map((edge) => ({
  id: edge.id,
  fromConnectorId: `${edge.from.nodeId}:${edge.from.port}`,
  toConnectorId: `${edge.to.nodeId}:${edge.to.port}`,
})));
const usage = $derived(materialReferences($project, assetId));
const replacementMaterials = $derived(
  Object.values($project.materials.assets).filter((candidate) => candidate.id !== assetId),
);

const palette: Array<{ kind: Exclude<MaterialNodeKind, 'surface-output'>; label: string }> = [
  { kind: 'color', label: 'Color' },
  { kind: 'scalar', label: 'Value' },
  { kind: 'texture-sample', label: 'Image Texture' },
  { kind: 'uv-coordinates', label: 'UV Coordinates' },
  { kind: 'uv-transform', label: 'UV Transform' },
  { kind: 'mix-color', label: 'Mix Color' },
];

function addNode(kind: Exclude<MaterialNodeKind, 'surface-output'>): void {
  const center = cameraCtl?.getCameraCenterPosition() ?? { x: 260, y: 180 };
  addMaterialNode(assetId, kind, { x: center.x - 125, y: center.y - 80 });
  addMenuOpen = false;
}

function deleteSelected(): void {
  if (!snapEngine) return;
  for (const selected of getSelectedNodes(snapEngine)) {
    const id = selected.metadata.nodeId;
    if (typeof id === 'string') removeMaterialNode(assetId, id);
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') addMenuOpen = false;
  if (event.key !== 'Delete' && event.key !== 'Backspace') return;
  if ((event.target as Element | null)?.closest('input, textarea, select, button, [contenteditable="true"]')) return;
  event.preventDefault();
  deleteSelected();
}

async function importTexture(event: Event): Promise<void> {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  textureStatus = 'Importing…';
  try {
    const texture = await createTextureAssetFromFile(file, {
      existingNames: Object.values($project.textures.assets).map((asset) => asset.name),
    });
    mutateProjectSlice({
      label: 'Import texture',
      change: projectChange('textures'),
      select: (document) => document.textures,
      replace: (document, textures) => { document.textures = textures; },
      mutate: (textures) => { textures.assets[texture.id] = texture; },
    });
    textureStatus = `Imported ${texture.name}`;
  } catch (error) {
    textureStatus = error instanceof Error ? error.message : String(error);
  }
  window.setTimeout(() => (textureStatus = 'Import texture'), 1800);
}

function duplicate(): void {
  const id = duplicateMaterialAsset(assetId);
  if (id) onOpenMaterial(id);
}

function removeAsset(): void {
  if (usage.length > 0) {
    replacementId = replacementMaterials[0]?.id ?? '';
    deleteOpen = true;
    return;
  }
  if (deleteMaterialAsset(assetId, null)) onDeleted();
}

function confirmRemoveAsset(): void {
  const replacement = replacementMaterials.find((candidate) => candidate.id === replacementId);
  if (!replacement) return;
  if (deleteMaterialAsset(assetId, replacement.id)) onDeleted();
}
</script>

<svelte:window onkeydown={handleKeydown} onpointerdown={() => (addMenuOpen = false)} />

{#if asset}
  <section class="node-canvas material-graph" aria-label={`${asset.name} material graph`}>
    <Engine id="material-node-canvas" bind:engine={snapEngine}>
      <Camera
        id="material-node-camera"
        bind:cameraControl={cameraCtl}
        wheelPan={true}
        wheelPanSensitivity={0.75}
        wheelZoomModifier="ctrlOrMeta"
        panButton="middle"
        edgePan={{ enabled: true, edgeDistance: 48, maxSpeed: 600 }}
        cameraConfig={{ zoomBounds: { min: 0.2, max: 2.5 } }}
      >
        <div class="node-layer">
          <div id="material-background" class="node-layer-background"></div>
          <ControlledGraph {lines} onLineChangeRequest={(request: LineChangeRequest) => applyMaterialLineChange(assetId, request)} />
          <Select callbacks={{
            canStart: ({ originalEvent }: { originalEvent: PointerEvent }) =>
              (originalEvent.target as Element | null)?.id === 'material-background',
            resolveSelectionMode: ({ originalEvent }: { originalEvent: PointerEvent }) =>
              originalEvent.shiftKey ? 'add' : 'replace',
          }} />
          {#each asset.graph.nodes as node (node.id)}
            <MaterialNode {node} {assetId} textures={$project.textures} />
          {/each}
        </div>
      </Camera>
    </Engine>

    <div class="material-graph-toolbar" role="toolbar" tabindex="0" aria-label="Material graph tools" onpointerdown={(event) => event.stopPropagation()}>
      <label class="material-name">Material name
        <input aria-label="Material name" value={asset.name}
          onchange={(event) => renameMaterialAsset(assetId, event.currentTarget.value)} />
      </label>
      <button onclick={() => (addMenuOpen = !addMenuOpen)} aria-label="＋ Add node" aria-haspopup="menu" aria-expanded={addMenuOpen}><Icon name="plus" /> Add node</button>
      <button onclick={duplicate}><Icon name="copy" /> Duplicate</button>
      <button class="danger" disabled={Object.keys($project.materials.assets).length <= 1} onclick={removeAsset}><Icon name="trash" /> Delete</button>
      <output class="material-usage">{usage.length === 0 ? 'Unused' : `${usage.length} scene ${usage.length === 1 ? 'use' : 'uses'}`}</output>
      <label class="texture-import">{textureStatus}
        <input class="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Import material texture" onchange={importTexture} />
      </label>
      {#if addMenuOpen}
        <div class="add-node-popover" role="menu">
          {#each palette as item (item.kind)}
            <button role="menuitem" onclick={() => addNode(item.kind)}>{item.label}</button>
          {/each}
        </div>
      {/if}
    </div>
    <aside class="texture-library" aria-label="Texture library">
      <span>Texture library</span>
      {#if Object.keys($project.textures.assets).length === 0}
        <p>Import PNG, JPEG, or WebP images, then choose them in an Image Texture node.</p>
      {:else}
        {#each Object.values($project.textures.assets) as texture (texture.id)}
          <div><strong>{texture.name}</strong><small>{texture.width}×{texture.height}</small></div>
        {/each}
      {/if}
    </aside>
    {#if deleteOpen}
      <div class="material-delete-dialog" role="dialog" aria-modal="true" aria-label={`Delete ${asset.name}`}>
        <strong>Replace material before deleting?</strong>
        <p>{asset.name} is assigned to {usage.length} scene {usage.length === 1 ? 'slot' : 'slots'}.</p>
        <ul>{#each usage.slice(0, 4) as reference}<li>{reference}</li>{/each}</ul>
        <label>Replacement
          <select bind:value={replacementId}>
            {#each replacementMaterials as candidate (candidate.id)}
              <option value={candidate.id}>{candidate.name}</option>
            {/each}
          </select>
        </label>
        <nav><button onclick={() => (deleteOpen = false)}>Cancel</button><button class="primary" disabled={!replacementId} onclick={confirmRemoveAsset}>Replace and delete</button></nav>
      </div>
    {/if}
  </section>
{:else}
  <div class="empty-panel-state"><strong>Material unavailable</strong><p>This material asset was deleted.</p></div>
{/if}

<style>
  .material-graph { position: relative; min-width: 0; min-height: 0; overflow: hidden; background: var(--ui-canvas); }
  .material-graph :global(#material-node-canvas) { position: absolute; inset: 0; }
  .node-layer { position: absolute; inset: 0; pointer-events: none; }
  .node-layer :global(.node) { pointer-events: auto; }
  .node-layer :global(#select-container) { z-index: 3; background: rgb(185 189 195 / 16%) !important; border: 1px solid rgb(185 189 195 / 70%); }
  .node-layer-background { position: absolute; inset: -4000px; pointer-events: auto; background: radial-gradient(circle at 1px 1px, #292c30 1px, transparent 0) 0 0 / 24px 24px, var(--ui-canvas); }
  .material-graph-toolbar { position: absolute; z-index: 1100; top: var(--ui-space-3); left: var(--ui-space-3); display: flex; align-items: end; gap: var(--ui-space-1); }
  .material-graph-toolbar button, .texture-import { min-height: var(--ui-control-md); padding: 0 var(--ui-space-2); border: 1px solid var(--ui-border); border-radius: var(--ui-radius-md); color: var(--ui-text-primary); background: rgb(29 31 34 / 96%); font: inherit; font-size: var(--ui-font-sm); cursor: pointer; }
  .material-name { display: grid; gap: var(--ui-space-1); color: var(--ui-text-muted); font-size: var(--ui-font-xs); }
  .material-name input { width: 170px; min-height: 30px; }
  .add-node-popover { position: absolute; top: 45px; left: 178px; display: grid; width: 180px; gap: var(--ui-space-1); padding: var(--ui-space-2); border: 1px solid var(--ui-border); border-radius: var(--ui-radius-lg); background: rgb(20 21 23 / 98%); box-shadow: 0 12px 32px rgb(0 0 0 / 45%); }
  .add-node-popover button { min-height: var(--ui-control-sm); border-color: transparent; background: transparent; text-align: left; }
  .texture-library { position: absolute; z-index: 1000; top: var(--ui-space-3); right: var(--ui-space-3); width: 190px; max-height: calc(100% - 24px); padding: var(--ui-space-2); overflow: auto; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-lg); color: var(--ui-text-primary); background: rgb(24 25 27 / 94%); box-shadow: 0 4px 14px rgb(0 0 0 / 45%); }
  .texture-library > span { color: var(--ui-text-muted); font-size: var(--ui-font-xs); font-weight: 700; }
  .texture-library p { color: var(--ui-text-dim); font-size: var(--ui-font-xs); line-height: var(--ui-line-body); }
  .texture-library div { display: grid; grid-template-columns: 1fr auto; gap: var(--ui-space-2); padding: var(--ui-space-2) 0; border-top: 1px solid var(--ui-border-subtle); font-size: var(--ui-font-xs); }
  .texture-library small { color: var(--ui-text-dim); }
  .material-usage { padding: var(--ui-space-2); color: var(--ui-text-muted); font-size: var(--ui-font-xs); }
  .material-delete-dialog { position: absolute; z-index: 1300; top: 50%; left: 50%; width: min(360px, calc(100% - 32px)); padding: 18px; border: 1px solid var(--ui-border-strong); border-radius: 8px; background: var(--ui-panel-raised); box-shadow: 0 24px 70px rgb(0 0 0 / 60%); transform: translate(-50%, -50%); }
  .material-delete-dialog strong { font-size: 13px; }
  .material-delete-dialog p, .material-delete-dialog li { color: var(--ui-text-secondary); font-size: 10px; line-height: 1.45; }
  .material-delete-dialog ul { max-height: 90px; padding-left: 18px; overflow: auto; }
  .material-delete-dialog label { display: grid; gap: 5px; color: var(--ui-text-muted); font-size: 9px; }
  .material-delete-dialog select { min-height: 34px; }
  .material-delete-dialog nav { display: flex; justify-content: flex-end; gap: 6px; margin-top: 14px; }
</style>
