<script lang="ts">
import type { MaterialAssetId } from '../../project/ids.js';
import type { ProjectTexturesV1 } from '../../project/types.js';
import { textureAssetDataUrl } from '../../project/texture-assets.js';
import {
  materialNodeTitle,
  type MaterialGraphNode,
  type MaterialSocketType,
} from '../../materials/graph.js';
import {
  moveMaterialNodes,
  removeMaterialNode,
  setTextureNodeAsset,
  updateMaterialNode,
} from '../../materials/store.js';
import BaseNode from '../nodes/BaseNode.svelte';
import TypedConnector from '../nodes/TypedConnector.svelte';
import type { PortType } from '../graph/types.js';
import { IBR_SURFACE_DESCRIPTORS } from '../../materials/ibr/presets.js';

let { node, assetId, textures }: {
  node: MaterialGraphNode;
  assetId: MaterialAssetId;
  textures: ProjectTexturesV1;
} = $props();

const socketPortType = (type: MaterialSocketType): PortType =>
  type === 'scalar' ? 'field' : type === 'uv' ? 'vector' : 'color';

function update(mutator: (draft: MaterialGraphNode) => void): void {
  updateMaterialNode(assetId, node.id, mutator);
}

function numberValue(event: Event): number | null {
  const value = Number((event.currentTarget as HTMLInputElement).value);
  return Number.isFinite(value) ? value : null;
}

function setOutputParam(key: string, value: string | number | boolean): void {
  update((draft) => {
    if (draft.kind === 'surface-output')
      (draft.params as unknown as Record<string, unknown>)[key] = value;
  });
}

const parameterEntries = $derived(node.kind === 'surface-output'
  ? Object.entries(node.params).filter(([key]) => !['baseColor', 'reflectionIntensity', 'specularStrength', 'opacity'].includes(key))
  : []);
const uvDescriptors: Array<[string, 'scale' | 'offset', 0 | 1]> = [
  ['Scale X', 'scale', 0],
  ['Scale Y', 'scale', 1],
  ['Offset X', 'offset', 0],
  ['Offset Y', 'offset', 1],
];
</script>

<BaseNode
  nodeId={node.id}
  kind={node.kind}
  label={materialNodeTitle(node)}
  x={node.position.x}
  y={node.position.y}
  deletable={node.kind !== 'surface-output'}
  onMove={(moves) => moveMaterialNodes(assetId, moves)}
  onDelete={(id) => removeMaterialNode(assetId, id)}
>
  {#if node.kind === 'surface-output'}
    <div class="surface-badge">{IBR_SURFACE_DESCRIPTORS[node.surface].description}</div>
    <div class="port-row input-row">
      <TypedConnector name="baseColor" portType={socketPortType('color')} />
      <span>Base color</span>
      <input aria-label="Fallback base color" type="color" value={node.params.baseColor}
        oninput={(event) => setOutputParam('baseColor', event.currentTarget.value)} />
    </div>
    {#if IBR_SURFACE_DESCRIPTORS[node.surface].specular}
      {#each ['reflectionIntensity', 'specularStrength'] as key}
        <div class="port-row input-row">
          <TypedConnector name={key} portType={socketPortType('scalar')} />
          <label>{key === 'reflectionIntensity' ? 'Reflection' : 'Specular'}
            <input aria-label={key} type="number" min="0" max="4" step="0.01"
              value={(node.params as unknown as Record<string, unknown>)[key] as number}
              oninput={(event) => { const value = numberValue(event); if (value !== null) setOutputParam(key, value); }} />
          </label>
        </div>
      {/each}
    {/if}
    {#if IBR_SURFACE_DESCRIPTORS[node.surface].transparent}
      <div class="port-row input-row">
        <TypedConnector name="opacity" portType={socketPortType('scalar')} />
        <label>Opacity
          <input aria-label="opacity" type="number" min="0" max="1" step="0.01" value={node.params.opacity}
            oninput={(event) => { const value = numberValue(event); if (value !== null) setOutputParam('opacity', value); }} />
        </label>
      </div>
    {/if}
    <details class="surface-parameters">
      <summary>Surface parameters</summary>
      <div class="parameter-list">
        {#each parameterEntries as [key, value] (key)}
          {#if typeof value === 'number'}
            <label><span>{key}</span><input aria-label={key} type="number" step="0.01" value={value}
              oninput={(event) => { const next = numberValue(event); if (next !== null) setOutputParam(key, next); }} /></label>
          {:else if typeof value === 'boolean'}
            <label class="boolean-param"><span>{key}</span><input aria-label={key} type="checkbox" checked={value}
              onchange={(event) => setOutputParam(key, event.currentTarget.checked)} /></label>
          {:else if typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)}
            <label><span>{key}</span><input aria-label={key} type="color" value={value}
              oninput={(event) => setOutputParam(key, event.currentTarget.value)} /></label>
          {:else if typeof value === 'string'}
            <label><span>{key}</span><input aria-label={key} value={value}
              onchange={(event) => setOutputParam(key, event.currentTarget.value)} /></label>
          {/if}
        {/each}
      </div>
    </details>
  {:else if node.kind === 'color'}
    <div class="node-value-row">
      <input aria-label="Color value" type="color" value={node.value}
        oninput={(event) => update((draft) => { if (draft.kind === 'color') draft.value = event.currentTarget.value; })} />
      <span>Color</span>
      <TypedConnector name="color" portType="color" maxConnectors={-1} allowDragOut={true} />
    </div>
  {:else if node.kind === 'scalar'}
    <label class="node-value-row">
      <input aria-label="Scalar value" type="number" min={node.minimum} max={node.maximum} step="0.01" value={node.value}
        oninput={(event) => { const value = numberValue(event); if (value !== null) update((draft) => { if (draft.kind === 'scalar') draft.value = value; }); }} />
      <span>Value</span>
      <TypedConnector name="value" portType="field" maxConnectors={-1} allowDragOut={true} />
    </label>
  {:else if node.kind === 'texture-sample'}
    <div class="port-row input-row"><TypedConnector name="uv" portType="vector" /><span>UV</span></div>
    {#if node.textureId && textures.assets[node.textureId]}
      <img class="texture-preview" src={textureAssetDataUrl(textures.assets[node.textureId]!)} alt="Texture preview" />
    {:else}
      <div class="texture-empty">No image selected</div>
    {/if}
    <label class="node-field">Image
      <select aria-label="Texture image" value={node.textureId ?? ''}
        onchange={(event) => setTextureNodeAsset(assetId, node.id, event.currentTarget.value ? event.currentTarget.value as never : null)}>
        <option value="">None</option>
        {#each Object.values(textures.assets) as texture (texture.id)}
          <option value={texture.id}>{texture.name}</option>
        {/each}
      </select>
    </label>
    <div class="port-row output-row"><span>Color</span><TypedConnector name="color" portType="color" maxConnectors={-1} allowDragOut={true} /></div>
  {:else if node.kind === 'uv-coordinates'}
    <label class="node-field">Channel
      <select aria-label="UV channel" value={node.channel}
        onchange={(event) => update((draft) => { if (draft.kind === 'uv-coordinates') draft.channel = Number(event.currentTarget.value) === 1 ? 1 : 0; })}>
        <option value="0">UV 0</option><option value="1">UV 1</option>
      </select>
    </label>
    <div class="port-row output-row"><span>UV</span><TypedConnector name="uv" portType="vector" maxConnectors={-1} allowDragOut={true} /></div>
  {:else if node.kind === 'uv-transform'}
    <div class="port-row input-row"><TypedConnector name="uv" portType="vector" /><span>UV</span></div>
    {#each uvDescriptors as descriptor}
      <label class="node-field">{descriptor[0]}
        <input aria-label={descriptor[0]} type="number" step="0.01" value={String(node[descriptor[1]][descriptor[2]] ?? 0)}
          oninput={(event) => { const value = numberValue(event); if (value !== null) update((draft) => { if (draft.kind === 'uv-transform') draft[descriptor[1]][descriptor[2]] = value; }); }} />
      </label>
    {/each}
    <label class="node-field">Rotation
      <input aria-label="UV rotation" type="number" step="0.01" value={node.rotation}
        oninput={(event) => { const value = numberValue(event); if (value !== null) update((draft) => { if (draft.kind === 'uv-transform') draft.rotation = value; }); }} />
    </label>
    <div class="port-row output-row"><span>UV</span><TypedConnector name="uv" portType="vector" maxConnectors={-1} allowDragOut={true} /></div>
  {:else if node.kind === 'mix-color'}
    <div class="port-row input-row"><TypedConnector name="a" portType="color" /><span>A</span></div>
    <div class="port-row input-row"><TypedConnector name="b" portType="color" /><span>B</span></div>
    <label class="node-field">Factor
      <input aria-label="Mix factor" type="range" min="0" max="1" step="0.01" value={node.factor}
        oninput={(event) => { const value = numberValue(event); if (value !== null) update((draft) => { if (draft.kind === 'mix-color') draft.factor = value; }); }} />
    </label>
    <div class="port-row output-row"><span>Color</span><TypedConnector name="color" portType="color" maxConnectors={-1} allowDragOut={true} /></div>
  {/if}
</BaseNode>

<style>
  .port-row, .node-value-row { display: flex; align-items: center; gap: 8px; min-height: 28px; }
  .input-row { justify-content: flex-start; }
  .output-row, .node-value-row { justify-content: flex-end; }
  .port-row label { display: grid; flex: 1; grid-template-columns: 1fr 74px; align-items: center; gap: 7px; text-transform: capitalize; }
  input, select { min-width: 0; width: 100%; font-size: 10px; }
  input[type='color'] { width: 44px; height: 24px; padding: 1px; }
  .surface-badge { margin-bottom: 5px; color: var(--ui-text-muted); font-size: 9px; }
  .surface-parameters { margin-top: 7px; padding-top: 6px; border-top: 1px solid var(--ui-border-subtle); }
  .surface-parameters summary { color: var(--ui-text-secondary); cursor: pointer; font-size: 9px; }
  .parameter-list { display: grid; gap: 5px; max-height: 250px; margin-top: 7px; overflow: auto; }
  .parameter-list label, .node-field { display: grid; grid-template-columns: minmax(0, 1fr) 86px; align-items: center; gap: 6px; font-size: 9px; }
  .parameter-list span { overflow: hidden; text-overflow: ellipsis; }
  .boolean-param input { width: auto; justify-self: end; }
  .texture-preview, .texture-empty { display: block; width: 100%; height: 92px; margin: 5px 0 8px; border: 1px solid var(--ui-border-subtle); border-radius: 4px; object-fit: cover; background: var(--ui-canvas-deep); }
  .texture-empty { display: grid; place-items: center; color: var(--ui-text-dim); font-size: 9px; }
  .node-field { margin: 4px 0; }
</style>
