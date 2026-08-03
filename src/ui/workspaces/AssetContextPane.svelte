<script lang="ts">
import { materialReferences } from '../../project/references.js';
import type { ProjectDocument } from '../../project/types.js';
import type { AssetEditorTarget } from '../workspace/store.js';
import Icon from '../Icon.svelte';

export let project: ProjectDocument;
export let target: AssetEditorTarget | null;
export let onUseScatter: () => void;

$: material = target?.kind === 'material' ? project.materials.assets[target.assetId] : null;
$: scatter = target?.kind === 'scatter' ? project.scatter.assets[target.assetId] : null;
$: materialUsage = material ? materialReferences(project, material.id) : [];
</script>

<aside class="editor-panel asset-context-pane" aria-label="Asset context inspector">
  <header class="editor-panel-header"><h2>{target?.kind === 'material' ? 'Material' : target?.kind === 'scatter' ? 'Particles' : 'Asset'}</h2></header>
  <div class="asset-context-content">
    {#if material}
      <section><h3>{material.name}</h3><p>Edits update every scene slot that uses this material.</p></section>
      <section><span>Scene usage</span><strong>{materialUsage.length} {materialUsage.length === 1 ? 'slot' : 'slots'}</strong>
        {#if materialUsage.length}<ul>{#each materialUsage as reference}<li>{reference}</li>{/each}</ul>{:else}<p>This material is not assigned to a scene object.</p>{/if}
      </section>
      <section><span>Graph</span><strong>{material.graph.nodes.length} nodes · {material.graph.edges.length} connections</strong><p>Use Image Texture, UV Coordinates, and UV Transform nodes for texture mapping.</p></section>
    {:else if scatter}
      <section><h3>{scatter.name}</h3><p>Opening and editing this definition does not change the rendered scene.</p></section>
      <section><span>Scene status</span><strong>{project.scatter.activeAssetId === scatter.id ? 'Used in scene' : 'Not used in scene'}</strong>
        {#if project.scatter.activeAssetId !== scatter.id}<button class="primary" on:click={onUseScatter}><Icon name="particles" /> Use in scene</button>{/if}
      </section>
      <section><span>Graph</span><strong>{scatter.graph.nodes.length} nodes · {scatter.graph.edges.length} connections</strong><p>The current project supports one scene particle definition at a time.</p></section>
    {:else}
      <section><h3>Choose an asset</h3><p>Open a material or particle definition from the browser.</p></section>
    {/if}
  </div>
</aside>
