<script lang="ts">
import type {
  MaterialAssetId,
  SceneObjectId,
  TerrainLayerId,
  WaterBodyId,
} from '../project/ids.js';
import type {
  ProjectDocument,
  ProjectSceneObjectV1,
  ProjectTransformV1,
  ProjectTerrainV1,
} from '../project/types.js';
import type { TerrainBrush, TerrainSculptMode } from '../terrain/heightfield.js';
import {
  TERRAIN_SELECTION_ID,
  activeSelectionId,
  type ViewportToolMode,
  type WorkspaceSelectionId,
} from './workspace/store.js';
import Icon from './Icon.svelte';

type TransformProperty = keyof ProjectTransformV1;

export let project: ProjectDocument;
export let selectedIds: readonly WorkspaceSelectionId[] = [];
export let toolMode: ViewportToolMode = 'select';
export let onRename: (id: SceneObjectId, name: string) => void;
export let onVisibility: (ids: readonly SceneObjectId[], visible: boolean) => void;
export let onTransform: (
  ids: readonly SceneObjectId[],
  property: TransformProperty,
  axis: number,
  value: number,
) => void;
export let onTool: (tool: 'move' | 'rotate' | 'scale') => void;
export let onOpenMaterial: (
  objectId: SceneObjectId,
  materialId: MaterialAssetId,
) => void;
export let onAssignMaterial: (
  objectId: SceneObjectId,
  slot: number,
  materialId: MaterialAssetId | null,
) => void;
export let onMakeMaterialUnique: (
  objectId: SceneObjectId,
  slot: number,
  materialId: MaterialAssetId,
) => void;
export let terrainBrush: TerrainBrush = { radius: 12, strength: 0.5, falloff: 1 };
export let terrainSculptMode: TerrainSculptMode = 'raise';
export let activeTerrainLayerId: TerrainLayerId | null = null;
export let terrainHoleOpen = true;
export let onTerrainTool: (tool: 'sculpt' | 'paint' | 'hole', mode?: TerrainSculptMode) => void;
export let onTerrainBrush: (brush: TerrainBrush) => void;
export let onTerrainLayerSelect: (id: TerrainLayerId) => void;
export let onTerrainLayerAdd: () => void;
export let onTerrainLayerUpdate: (id: TerrainLayerId, update: Partial<ProjectTerrainV1['surfaceLayers'][number]>) => void;
export let onTerrainHoleOpen: (open: boolean) => void;
export let onWaterAdd: () => void;
export let onWaterUpdate: (id: WaterBodyId, update: Partial<ProjectTerrainV1['waterBodies'][number]>) => void;
export let onWaterDelete: (id: WaterBodyId) => void;
export let onTerrainLod: (update: Partial<ProjectTerrainV1['lod']>) => void;
export let onTerrainScatterReproject: () => void;

function sceneIds(ids: readonly WorkspaceSelectionId[]): SceneObjectId[] {
  return ids.filter((id): id is SceneObjectId => id.startsWith('object:'));
}

function numericValue(event: Event): number | null {
  const value = Number((event.currentTarget as HTMLInputElement).value);
  return Number.isFinite(value) ? value : null;
}

$: activeId = activeSelectionId({ selectedIds });
$: activeObject = activeId?.startsWith('object:')
  ? project.scene.objects[activeId]
  : undefined;
$: selectedObjectIds = sceneIds(selectedIds);
$: selectionLabel = selectedIds.length > 1
  ? `${selectedIds.length} items selected`
  : activeObject?.name ?? (activeId === TERRAIN_SELECTION_ID ? 'Terrain' : 'Nothing selected');
$: sourceLabel = activeObject?.source.kind === 'group'
  ? 'group'
  : activeObject?.source.kind === 'builtin'
    ? activeObject.source.builtin
    : activeObject?.source.kind === 'model'
      ? project.models.assets[activeObject.source.assetId]?.name ?? 'Imported model'
      : '';

function materialUseCount(id: MaterialAssetId): number {
  return Object.values(project.scene.objects).reduce(
    (count, object) => count + object.materialSlots.filter((slot) => slot.materialId === id).length,
    0,
  );
}
</script>

<aside class="editor-panel inspector-pane" aria-label="Inspector">
  <header class="editor-panel-header">
    <h2>Inspector</h2>
    <output aria-label="Selection summary">{selectionLabel}</output>
  </header>

  <div class="inspector-content">
    {#if activeId === null}
      <div class="empty-panel-state">
        <strong>No selection</strong>
        <p>Select an item in the Outliner or viewport to inspect it.</p>
      </div>
    {:else if activeId === TERRAIN_SELECTION_ID}
      <section class="inspector-section">
        <h3>Terrain</h3>
        <p class="inspector-note">Paint directly in the viewport. Strokes are undoable and saved with the project.</p>
        <div class="inspector-readout"><span>Topology</span><strong>{project.terrain.kind}</strong></div>
        <div class="inspector-readout"><span>Size</span><strong>{project.terrain.size[0]} × {project.terrain.size[1]} m</strong></div>
        <div class="inspector-readout"><span>Grid</span><strong>{project.terrain.resolution}² · {project.terrain.chunkSize}-cell chunks</strong></div>
      </section>
      <section class="inspector-section terrain-brush-section">
        <h3>Sculpt</h3>
        <div class="inspector-tool-modes terrain-tool-grid" aria-label="Terrain tools">
          {#each ['raise', 'lower', 'smooth', 'flatten'] as mode}
            <button
              class:active={toolMode === 'sculpt' && terrainSculptMode === mode}
              aria-pressed={toolMode === 'sculpt' && terrainSculptMode === mode}
              on:click={() => onTerrainTool('sculpt', mode as TerrainSculptMode)}
            >{mode}</button>
          {/each}
          <button class:active={toolMode === 'paint'} aria-pressed={toolMode === 'paint'} on:click={() => onTerrainTool('paint')}>Paint</button>
          <button class:active={toolMode === 'hole' && terrainHoleOpen} aria-pressed={toolMode === 'hole' && terrainHoleOpen} on:click={() => { onTerrainHoleOpen(true); onTerrainTool('hole'); }}>Hole</button>
          <button class:active={toolMode === 'hole' && !terrainHoleOpen} aria-pressed={toolMode === 'hole' && !terrainHoleOpen} on:click={() => { onTerrainHoleOpen(false); onTerrainTool('hole'); }}>Fill</button>
        </div>
        <label class="inspector-field">Radius
          <input aria-label="Terrain brush radius" type="range" min="1" max="48" step="1" value={terrainBrush.radius} on:input={(event) => onTerrainBrush({ ...terrainBrush, radius: Number(event.currentTarget.value) })} />
          <output>{terrainBrush.radius.toFixed(0)} m</output>
        </label>
        <label class="inspector-field">Strength
          <input aria-label="Terrain brush strength" type="range" min="0.05" max="2" step="0.05" value={terrainBrush.strength} on:input={(event) => onTerrainBrush({ ...terrainBrush, strength: Number(event.currentTarget.value) })} />
          <output>{terrainBrush.strength.toFixed(2)}</output>
        </label>
        <label class="inspector-field">Falloff
          <input aria-label="Terrain brush falloff" type="range" min="0.2" max="4" step="0.1" value={terrainBrush.falloff} on:input={(event) => onTerrainBrush({ ...terrainBrush, falloff: Number(event.currentTarget.value) })} />
          <output>{terrainBrush.falloff.toFixed(1)}</output>
        </label>
      </section>
      <section class="inspector-section">
        <h3>Surface layers</h3>
        {#each project.terrain.surfaceLayers as layer (layer.id)}
          <div class="terrain-layer-row" class:active={activeTerrainLayerId === layer.id}>
            <input type="radio" name="terrain-layer" aria-label={`Select ${layer.name}`} checked={activeTerrainLayerId === layer.id} on:change={() => onTerrainLayerSelect(layer.id)} />
            <input aria-label={`${layer.name} color`} type="color" value={layer.color} on:input={(event) => onTerrainLayerUpdate(layer.id, { color: event.currentTarget.value })} />
            <input aria-label="Terrain layer name" value={layer.name} on:change={(event) => onTerrainLayerUpdate(layer.id, { name: event.currentTarget.value })} />
            <select aria-label={`${layer.name} texture`} value={layer.textureId ?? ''} on:change={(event) => onTerrainLayerUpdate(layer.id, { textureId: event.currentTarget.value ? event.currentTarget.value as ProjectTerrainV1['surfaceLayers'][number]['textureId'] : null })}>
              <option value="">Color only</option>
              {#each Object.values(project.textures.assets) as texture (texture.id)}<option value={texture.id}>{texture.name}</option>{/each}
            </select>
            <label>UV <input aria-label={`${layer.name} UV scale`} type="number" min="0.1" step="0.5" value={layer.uvScale} on:change={(event) => onTerrainLayerUpdate(layer.id, { uvScale: Number(event.currentTarget.value) })} /></label>
          </div>
        {/each}
        <button on:click={onTerrainLayerAdd}><Icon name="plus" /> Surface layer</button>
      </section>
      <section class="inspector-section">
        <h3>Water</h3>
        {#each project.terrain.waterBodies as water (water.id)}
          <div class="terrain-water-row">
            <input aria-label="Water name" value={water.name} on:change={(event) => onWaterUpdate(water.id, { name: event.currentTarget.value })} />
            <label>Height <input aria-label={`${water.name} height`} type="number" step="0.25" value={water.height} on:change={(event) => onWaterUpdate(water.id, { height: Number(event.currentTarget.value) })} /></label>
            <input aria-label={`${water.name} color`} type="color" value={water.color} on:input={(event) => onWaterUpdate(water.id, { color: event.currentTarget.value })} />
            <label>Opacity <input aria-label={`${water.name} opacity`} type="range" min="0" max="1" step="0.05" value={water.opacity} on:input={(event) => onWaterUpdate(water.id, { opacity: Number(event.currentTarget.value) })} /></label>
            <label>X <input aria-label={`${water.name} X`} type="number" value={water.position[0]} on:change={(event) => onWaterUpdate(water.id, { position: [Number(event.currentTarget.value), water.position[1]] })} /></label>
            <label>Z <input aria-label={`${water.name} Z`} type="number" value={water.position[1]} on:change={(event) => onWaterUpdate(water.id, { position: [water.position[0], Number(event.currentTarget.value)] })} /></label>
            <label>Width <input aria-label={`${water.name} width`} type="number" min="0.1" value={water.size[0]} on:change={(event) => onWaterUpdate(water.id, { size: [Number(event.currentTarget.value), water.size[1]] })} /></label>
            <label>Depth <input aria-label={`${water.name} depth`} type="number" min="0.1" value={water.size[1]} on:change={(event) => onWaterUpdate(water.id, { size: [water.size[0], Number(event.currentTarget.value)] })} /></label>
            <button class="danger" aria-label={`Delete ${water.name}`} on:click={() => onWaterDelete(water.id)}><Icon name="trash" /> Delete water</button>
          </div>
        {/each}
        <button on:click={onWaterAdd}><Icon name="plus" /> Water body</button>
      </section>
      <section class="inspector-section">
        <h3>LOD</h3>
        <label class="inspector-field">Levels <input aria-label="Terrain LOD levels" type="number" min="1" max="5" step="1" value={project.terrain.lod.levels} on:change={(event) => onTerrainLod({ levels: Number(event.currentTarget.value) })} /></label>
        <label class="inspector-field">Distance scale <input aria-label="Terrain LOD distance scale" type="number" min="0.25" max="8" step="0.25" value={project.terrain.lod.distanceScale} on:change={(event) => onTerrainLod({ distanceScale: Number(event.currentTarget.value) })} /></label>
      </section>
      <section class="inspector-section">
        <h3>Particle placement</h3>
        <p class="inspector-note">Terrain strokes stay interactive while dense vegetation remains stable. Reproject when the terrain shape is ready.</p>
        <button on:click={onTerrainScatterReproject}><Icon name="particles" /> Reproject particles to terrain</button>
      </section>
    {:else if activeObject}
      <section class="inspector-section">
        <h3>Object</h3>
        <label class="inspector-field">Name
          <input
            aria-label="Object name"
            value={activeObject.name}
            disabled={selectedObjectIds.length !== 1}
            on:change={(event) => onRename(activeObject.id, event.currentTarget.value)}
          />
        </label>
        <label class="inspector-check">
          <input
            type="checkbox"
            aria-label="Object visible"
            checked={selectedObjectIds.every((id) => project.scene.objects[id]?.visible)}
            on:change={(event) => onVisibility(selectedObjectIds, event.currentTarget.checked)}
          />
          Visible{selectedObjectIds.length > 1 ? ` (${selectedObjectIds.length} objects)` : ''}
        </label>
        <div class="inspector-readout"><span>Source</span><strong>{sourceLabel}</strong></div>
      </section>

      <section class="inspector-section">
        <h3>Transform</h3>
        <div class="inspector-tool-modes" aria-label="Transform tool">
          <button
            class:active={toolMode === 'move'}
            aria-pressed={toolMode === 'move'}
            on:click={() => onTool('move')}
          >Move <kbd>W</kbd></button>
          <button
            class:active={toolMode === 'rotate'}
            aria-pressed={toolMode === 'rotate'}
            on:click={() => onTool('rotate')}
          >Rotate <kbd>E</kbd></button>
          <button
            class:active={toolMode === 'scale'}
            aria-pressed={toolMode === 'scale'}
            on:click={() => onTool('scale')}
          >Scale <kbd>R</kbd></button>
        </div>
        {#each [
          ['Position', 'position', 0.1],
          ['Rotation', 'rotation', 0.01],
          ['Scale', 'scale', 0.1],
        ] as vector}
          <div class="inspector-vector">
            <span>{vector[0]}</span>
            {#each ['X', 'Y', 'Z'] as axis, index}
              <label>{axis}
                <input
                  aria-label={`Object ${vector[1]} ${axis}`}
                  type="number"
                  min={vector[1] === 'scale' ? 0.01 : undefined}
                  max={vector[1] === 'scale' ? 128 : undefined}
                  step={vector[2]}
                  value={activeObject.transform[vector[1] as TransformProperty][index]}
                  on:change={(event) => {
                    const value = numericValue(event);
                    if (value !== null)
                      onTransform(
                        selectedObjectIds,
                        vector[1] as TransformProperty,
                        index,
                        value,
                      );
                  }}
                />
              </label>
            {/each}
          </div>
        {/each}
      </section>

      {#if activeObject.materialSlots.length > 0}
        <section class="inspector-section">
          <h3>Materials</h3>
          {#each activeObject.materialSlots as materialSlot (materialSlot.slot)}
            <div class="material-slot">
              <div>
                <span>Slot {materialSlot.slot + 1}</span>
                <strong>{materialSlot.name}</strong>
              </div>
              <select
                aria-label={`Material for slot ${materialSlot.slot + 1}`}
                value={materialSlot.materialId ?? ''}
                on:change={(event) => onAssignMaterial(
                  activeObject.id,
                  materialSlot.slot,
                  event.currentTarget.value
                    ? event.currentTarget.value as MaterialAssetId
                    : null,
                )}
              >
                <option value="">Original material</option>
                {#each Object.values(project.materials.assets) as material (material.id)}
                  <option value={material.id}>{material.name}</option>
                {/each}
              </select>
              {#if materialSlot.materialId}
                <button
                  aria-label={`Edit material slot ${materialSlot.slot + 1}`}
                  on:click={() => onOpenMaterial(activeObject.id, materialSlot.materialId!)}
                ><Icon name="material" /> Edit</button>
                <button
                  aria-label={`Make material slot ${materialSlot.slot + 1} unique`}
                  disabled={materialUseCount(materialSlot.materialId) <= 1}
                  on:click={() => onMakeMaterialUnique(activeObject.id, materialSlot.slot, materialSlot.materialId!)}
                  title={materialUseCount(materialSlot.materialId) <= 1 ? 'This material is already unique' : 'Duplicate this shared material for this slot'}
                ><Icon name="copy" /> Make unique</button>
              {/if}
            </div>
          {/each}
        </section>
      {/if}
    {/if}
  </div>
</aside>
