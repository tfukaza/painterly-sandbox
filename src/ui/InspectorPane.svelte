<script lang="ts">
import type {
  MaterialAssetId,
  SceneObjectId,
  TerrainLayerId,
  WaterBodyId,
} from '../project/ids.js';
import type {
  ProjectDocument,
  ProjectReflectionProbeSourceV1,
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
export let onReflectionProbeUpdate: (
  id: SceneObjectId,
  source: ProjectReflectionProbeSourceV1,
) => void;
export let onReflectionSourceAssign: (
  objectId: SceneObjectId,
  sourceId: SceneObjectId | null,
) => void;
export let onReflectionProbeRefresh: (id: SceneObjectId) => void;
export let terrainBrush: TerrainBrush = { radius: 12, strength: 0.5, falloff: 1 };
export let terrainSculptMode: TerrainSculptMode = 'raise';
export let activeTerrainLayerId: TerrainLayerId | null = null;
export let terrainHoleOpen = true;
export let terrainPaintShape: 'brush' | 'box' = 'brush';
export let terrainPaintBox = { centerX: 0, centerZ: 0, width: 24, depth: 24 };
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
export let onTerrainPaintShape: (shape: 'brush' | 'box') => void;
export let onTerrainPaintBox: (value: typeof terrainPaintBox) => void;
export let onTerrainPaintBoxApply: () => void;
export let onTerrainPlace: () => void;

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
$: sourceLabel = activeObject?.source.kind === 'group'
  ? 'group'
  : activeObject?.source.kind === 'terrain'
    ? 'heightfield'
    : activeObject?.source.kind === 'builtin'
    ? activeObject.source.builtin
    : activeObject?.source.kind === 'model'
      ? project.models.assets[activeObject.source.assetId]?.name ?? 'Imported model'
      : activeObject?.source.kind === 'reflection-probe'
        ? activeObject.source.shape === 'sphere'
          ? 'Sphere reflection probe'
          : 'Planar reflection'
      : '';
$: terrainObject = activeObject?.source.kind === 'terrain' ? activeObject : null;
$: activeTerrainLayer = project.terrain.surfaceLayers.find((layer) => layer.id === activeTerrainLayerId) ?? null;
$: terrainWorldSize = terrainObject
  ? ([
      project.terrain.size[0] * terrainObject.transform.scale[0],
      project.terrain.size[1] * terrainObject.transform.scale[2],
    ] satisfies [number, number])
  : ([...project.terrain.size] satisfies [number, number]);
$: reflectionSources = Object.values(project.scene.objects)
  .filter((object) => object.source.kind === 'reflection-probe')
  .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));

function materialUseCount(id: MaterialAssetId): number {
  return Object.values(project.scene.objects).reduce(
    (count, object) => count + object.materialSlots.filter((slot) => slot.materialId === id).length,
    0,
  );
}

const terrainBoxFields = [
  ['Center X', 'centerX'],
  ['Center Z', 'centerZ'],
  ['Width', 'width'],
  ['Depth', 'depth'],
] as const;

function updateSphereReflectionProbe(
  id: SceneObjectId,
  update: Partial<Extract<ProjectReflectionProbeSourceV1, { shape: 'sphere' }>>,
): void {
  const source = project.scene.objects[id]?.source;
  if (source?.kind !== 'reflection-probe' || source.shape !== 'sphere') return;
  onReflectionProbeUpdate(id, { ...source, ...update });
}

function updatePlanarReflectionProbe(
  id: SceneObjectId,
  update: Partial<Extract<ProjectReflectionProbeSourceV1, { shape: 'planar' }>>,
): void {
  const source = project.scene.objects[id]?.source;
  if (source?.kind !== 'reflection-probe' || source.shape !== 'planar') return;
  onReflectionProbeUpdate(id, { ...source, ...update });
}

function updateReflectionProbePriority(id: SceneObjectId, priority: number): void {
  const source = project.scene.objects[id]?.source;
  if (source?.kind !== 'reflection-probe') return;
  onReflectionProbeUpdate(id, { ...source, priority });
}
</script>

<aside class="editor-panel inspector-pane" aria-label="Inspector">
  <div class="inspector-content">
    {#if activeId === null}
      <div class="empty-panel-state">
        <strong>No selection</strong>
        <p>Select an item in the Outliner or viewport to inspect it.</p>
      </div>
    {:else if activeId === TERRAIN_SELECTION_ID && !terrainObject}
      <div class="empty-panel-state terrain-empty-state">
        <Icon name="terrain" />
        <strong>No terrain in this scene</strong>
        <p>The heightfield data is preserved. Place it when you are ready to edit the landscape.</p>
        <button class="primary" on:click={onTerrainPlace}><Icon name="plus" /> Place terrain</button>
      </div>
    {:else if terrainObject}
      <section class="inspector-section terrain-object-section">
        <div class="inspector-section-title"><h3>Terrain</h3><span>Heightfield</span></div>
        <label class="inspector-field">Name
          <input aria-label="Terrain name" value={terrainObject.name} on:change={(event) => onRename(terrainObject.id, event.currentTarget.value)} />
        </label>
        <label class="inspector-check"><input type="checkbox" checked={terrainObject.visible} on:change={(event) => onVisibility([terrainObject.id], event.currentTarget.checked)} />Visible</label>
        <div class="terrain-summary-grid">
          <div><span>Footprint</span><strong>{terrainWorldSize[0].toFixed(0)} × {terrainWorldSize[1].toFixed(0)} m</strong></div>
          <div><span>Grid</span><strong>{project.terrain.resolution}²</strong></div>
        </div>
      </section>

      <section class="inspector-section">
        <h3>Transform</h3>
        {#each [
          ['Position', 'position', 0.1],
          ['Scale', 'scale', 0.1],
        ] as vector}
          <div class="inspector-vector terrain-transform-vector">
            <span>{vector[0]}</span>
            {#each ['X', 'Y', 'Z'] as axis, index}
              <label>{axis}
                <input aria-label={`Terrain ${vector[1]} ${axis}`} type="number" min={vector[1] === 'scale' ? 0.01 : undefined} max={vector[1] === 'scale' ? 128 : undefined} step={vector[2]} value={terrainObject.transform[vector[1] as TransformProperty][index]} on:change={(event) => { const value = numericValue(event); if (value !== null) onTransform([terrainObject.id], vector[1] as TransformProperty, index, value); }} />
              </label>
            {/each}
          </div>
        {/each}
        <p class="inspector-note">X and Z resize the terrain while texture size and particle density remain in world units. Y exaggerates height.</p>
      </section>

      <section class="inspector-section terrain-authoring-section">
        <h3>Terrain tools</h3>
        <div class="terrain-mode-tabs" role="group" aria-label="Terrain editing mode">
          <button class:active={toolMode === 'sculpt'} aria-pressed={toolMode === 'sculpt'} on:click={() => onTerrainTool('sculpt', terrainSculptMode)}>Sculpt</button>
          <button class:active={toolMode === 'paint'} aria-pressed={toolMode === 'paint'} on:click={() => onTerrainTool('paint')}>Paint</button>
          <button class:active={toolMode === 'hole'} aria-pressed={toolMode === 'hole'} on:click={() => onTerrainTool('hole')}>Holes</button>
        </div>
        {#if toolMode === 'sculpt'}
          <div class="terrain-operation-grid" aria-label="Sculpt operation">
            {#each ['raise', 'lower', 'smooth', 'flatten'] as mode}
              <button class:active={terrainSculptMode === mode} aria-pressed={terrainSculptMode === mode} on:click={() => onTerrainTool('sculpt', mode as TerrainSculptMode)}>{mode}</button>
            {/each}
          </div>
        {:else if toolMode === 'hole'}
          <div class="terrain-operation-grid two" aria-label="Hole operation">
            <button class:active={terrainHoleOpen} aria-pressed={terrainHoleOpen} on:click={() => onTerrainHoleOpen(true)}>Cut hole</button>
            <button class:active={!terrainHoleOpen} aria-pressed={!terrainHoleOpen} on:click={() => onTerrainHoleOpen(false)}>Fill hole</button>
          </div>
        {/if}
        {#if toolMode !== 'paint' || terrainPaintShape === 'brush'}
          <div class="terrain-brush-controls">
            <label><span>Radius</span><input aria-label="Terrain brush radius" type="range" min="1" max="48" step="1" value={terrainBrush.radius} on:input={(event) => onTerrainBrush({ ...terrainBrush, radius: Number(event.currentTarget.value) })} /><output>{terrainBrush.radius.toFixed(0)} m</output></label>
            <label><span>Strength</span><input aria-label="Terrain brush strength" type="range" min="0.05" max="2" step="0.05" value={terrainBrush.strength} on:input={(event) => onTerrainBrush({ ...terrainBrush, strength: Number(event.currentTarget.value) })} /><output>{terrainBrush.strength.toFixed(2)}</output></label>
            <label><span>Falloff</span><input aria-label="Terrain brush falloff" type="range" min="0.2" max="4" step="0.1" value={terrainBrush.falloff} on:input={(event) => onTerrainBrush({ ...terrainBrush, falloff: Number(event.currentTarget.value) })} /><output>{terrainBrush.falloff.toFixed(1)}</output></label>
          </div>
        {/if}
      </section>

      <section class="inspector-section terrain-paints-section">
        <div class="inspector-section-title"><h3>Terrain paints</h3><button class="icon-button compact" aria-label="Add terrain paint" title="Add terrain paint" on:click={onTerrainLayerAdd}><Icon name="plus" /></button></div>
        <div class="terrain-paint-list" role="listbox" aria-label="Terrain paints">
          {#each project.terrain.surfaceLayers as layer (layer.id)}
            <button class:selected={activeTerrainLayerId === layer.id} role="option" aria-selected={activeTerrainLayerId === layer.id} on:click={() => onTerrainLayerSelect(layer.id)}>
              <span class="terrain-color-swatch" style={`--terrain-color: ${layer.color}`}></span>
              <span><strong>{layer.name}</strong><small>{layer.purpose === 'surface' ? 'Surface' : layer.purpose === 'grass' ? 'Surface + grass' : 'Surface + shrubs'}</small></span>
            </button>
          {/each}
        </div>
        {#if activeTerrainLayer}
          <div class="terrain-paint-editor">
            <label class="inspector-field">Name<input aria-label="Terrain paint name" value={activeTerrainLayer.name} on:change={(event) => onTerrainLayerUpdate(activeTerrainLayer.id, { name: event.currentTarget.value })} /></label>
            <label class="terrain-color-field"><span>Color</span><input aria-label={`${activeTerrainLayer.name} color`} type="color" value={activeTerrainLayer.color} on:input={(event) => onTerrainLayerUpdate(activeTerrainLayer.id, { color: event.currentTarget.value })} /><output>{activeTerrainLayer.color.toUpperCase()}</output></label>
            <label class="inspector-field">Texture<select aria-label={`${activeTerrainLayer.name} texture`} value={activeTerrainLayer.textureId ?? ''} on:change={(event) => onTerrainLayerUpdate(activeTerrainLayer.id, { textureId: event.currentTarget.value ? event.currentTarget.value as ProjectTerrainV1['surfaceLayers'][number]['textureId'] : null })}><option value="">Color only</option>{#each Object.values(project.textures.assets) as texture (texture.id)}<option value={texture.id}>{texture.name}</option>{/each}</select></label>
            <div class="terrain-paint-inline-fields">
              <label>Texture size <span><input aria-label={`${activeTerrainLayer.name} texture size`} type="number" min="0.1" step="0.5" value={Number(activeTerrainLayer.tileSize.toFixed(2))} on:change={(event) => onTerrainLayerUpdate(activeTerrainLayer.id, { tileSize: Number(event.currentTarget.value) })} /><small>m</small></span></label>
              <label>Placement<select aria-label={`${activeTerrainLayer.name} particle placement`} value={activeTerrainLayer.purpose} on:change={(event) => onTerrainLayerUpdate(activeTerrainLayer.id, { purpose: event.currentTarget.value as ProjectTerrainV1['surfaceLayers'][number]['purpose'] })}><option value="surface">Surface only</option><option value="grass">Surface + grass</option><option value="shrubs">Surface + shrubs</option></select></label>
            </div>
            <div class="terrain-shape-control">
              <span>Paint shape</span>
              <div role="group" aria-label="Terrain paint shape"><button class:active={terrainPaintShape === 'brush'} aria-pressed={terrainPaintShape === 'brush'} on:click={() => onTerrainPaintShape('brush')}>Brush</button><button class:active={terrainPaintShape === 'box'} aria-pressed={terrainPaintShape === 'box'} on:click={() => onTerrainPaintShape('box')}>Box</button></div>
            </div>
            {#if terrainPaintShape === 'box'}
              <div class="terrain-box-fields">
                {#each terrainBoxFields as field}
                  <label>{field[0]}<input aria-label={`Terrain paint ${field[0]}`} type="number" min={field[1] === 'width' || field[1] === 'depth' ? 0.1 : undefined} step="0.5" value={terrainPaintBox[field[1]]} on:change={(event) => onTerrainPaintBox({ ...terrainPaintBox, [field[1]]: Number(event.currentTarget.value) })} /></label>
                {/each}
              </div>
              <button class="primary terrain-apply-box" on:click={onTerrainPaintBoxApply}>Apply box region</button>
            {/if}
          </div>
        {/if}
      </section>

      <details class="inspector-disclosure">
        <summary><span>Water</span><output>{project.terrain.waterBodies.length}</output></summary>
        <div class="inspector-disclosure-content">
          {#each project.terrain.waterBodies as water (water.id)}
            <div class="terrain-water-row compact">
              <div class="terrain-water-title"><input aria-label="Water name" value={water.name} on:change={(event) => onWaterUpdate(water.id, { name: event.currentTarget.value })} /><button class="icon-button compact danger" aria-label={`Delete ${water.name}`} title={`Delete ${water.name}`} on:click={() => onWaterDelete(water.id)}><Icon name="trash" /></button></div>
              <label class="terrain-color-field"><span>Color</span><input aria-label={`${water.name} color`} type="color" value={water.color} on:input={(event) => onWaterUpdate(water.id, { color: event.currentTarget.value })} /><output>{water.color.toUpperCase()}</output></label>
              <div class="terrain-water-fields"><label>Height<input type="number" step="0.25" value={water.height} on:change={(event) => onWaterUpdate(water.id, { height: Number(event.currentTarget.value) })} /></label><label>Opacity<input type="number" min="0" max="1" step="0.05" value={water.opacity} on:change={(event) => onWaterUpdate(water.id, { opacity: Number(event.currentTarget.value) })} /></label><label>X<input type="number" value={water.position[0]} on:change={(event) => onWaterUpdate(water.id, { position: [Number(event.currentTarget.value), water.position[1]] })} /></label><label>Z<input type="number" value={water.position[1]} on:change={(event) => onWaterUpdate(water.id, { position: [water.position[0], Number(event.currentTarget.value)] })} /></label><label>Width<input type="number" min="0.1" value={water.size[0]} on:change={(event) => onWaterUpdate(water.id, { size: [Number(event.currentTarget.value), water.size[1]] })} /></label><label>Depth<input type="number" min="0.1" value={water.size[1]} on:change={(event) => onWaterUpdate(water.id, { size: [water.size[0], Number(event.currentTarget.value)] })} /></label></div>
            </div>
          {/each}
          <button on:click={onWaterAdd}><Icon name="plus" /> Add water</button>
        </div>
      </details>

      <details class="inspector-disclosure">
        <summary><span>Advanced</span></summary>
        <div class="inspector-disclosure-content">
          <div class="terrain-paint-inline-fields"><label>LOD levels<input aria-label="Terrain LOD levels" type="number" min="1" max="5" step="1" value={project.terrain.lod.levels} on:change={(event) => onTerrainLod({ levels: Number(event.currentTarget.value) })} /></label><label>Distance scale<input aria-label="Terrain LOD distance scale" type="number" min="0.25" max="8" step="0.25" value={project.terrain.lod.distanceScale} on:change={(event) => onTerrainLod({ distanceScale: Number(event.currentTarget.value) })} /></label></div>
          <p class="inspector-note">Particle paints update on rebuild so sculpt strokes stay responsive.</p>
          <button on:click={onTerrainScatterReproject}><Icon name="particles" /> Rebuild particles</button>
        </div>
      </details>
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
        {#each (activeObject.source.kind === 'reflection-probe' ? [
          ['Position', 'position', 0.1],
          ['Rotation', 'rotation', 0.01],
        ] : [
          ['Position', 'position', 0.1],
          ['Rotation', 'rotation', 0.01],
          ['Scale', 'scale', 0.1],
        ]) as vector}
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

      {#if activeObject.source.kind === 'reflection-probe'}
        <section class="inspector-section">
          <h3>{activeObject.source.shape === 'sphere' ? 'Reflection Probe' : 'Planar Reflection'}</h3>
          {#if activeObject.source.shape === 'sphere'}
            <label class="inspector-field">Radius
              <input
                aria-label="Reflection probe radius"
                type="number"
                min="0.01"
                step="0.5"
                value={activeObject.source.radius}
                on:change={(event) => {
                  const value = numericValue(event);
                  if (value !== null && value > 0)
                    updateSphereReflectionProbe(activeObject.id, { radius: value });
                }}
              />
            </label>
            <label class="inspector-field">Resolution
              <select
                aria-label="Reflection probe resolution"
                value={activeObject.source.resolution}
                on:change={(event) => updateSphereReflectionProbe(activeObject.id, {
                  resolution: Number(event.currentTarget.value) as 128 | 256 | 512,
                })}
              >
                <option value={128}>128 px</option>
                <option value={256}>256 px</option>
                <option value={512}>512 px</option>
              </select>
            </label>
          {:else}
            <div class="inspector-vector">
              <span>Size</span>
              {#each ['Width', 'Height'] as label, index}
                <label>{label}
                  <input
                    aria-label={`Planar reflection ${label.toLowerCase()}`}
                    type="number"
                    min="0.01"
                    step="0.5"
                    value={activeObject.source.size[index]}
                    on:change={(event) => {
                      const value = numericValue(event);
                      if (value === null || value <= 0) return;
                      const current = project.scene.objects[activeObject.id]?.source;
                      if (current?.kind !== 'reflection-probe' || current.shape !== 'planar') return;
                      const size: [number, number] = [...current.size];
                      size[index] = value;
                      updatePlanarReflectionProbe(activeObject.id, { size });
                    }}
                  />
                </label>
              {/each}
            </div>
            <label class="inspector-field">Resolution scale
              <select
                aria-label="Planar reflection resolution scale"
                value={activeObject.source.resolutionScale}
                on:change={(event) => updatePlanarReflectionProbe(activeObject.id, {
                  resolutionScale: Number(event.currentTarget.value) as 0.25 | 0.5 | 1,
                })}
              >
                <option value={0.25}>Quarter</option>
                <option value={0.5}>Half</option>
                <option value={1}>Full</option>
              </select>
            </label>
          {/if}
          <label class="inspector-field">Priority
            <input
              aria-label="Reflection source priority"
              type="number"
              step="1"
              value={activeObject.source.priority}
              on:change={(event) => {
                const value = numericValue(event);
                if (value !== null)
                  updateReflectionProbePriority(activeObject.id, Math.round(value));
              }}
            />
          </label>
          <button on:click={() => onReflectionProbeRefresh(activeObject.id)}><Icon name="redo" /> Refresh reflection</button>
          <p class="inspector-note">Dimensions are independent of object scale. Local +Z is the reflective side of a planar source.</p>
        </section>
      {:else if activeObject.source.kind === 'builtin' || activeObject.source.kind === 'model'}
        <section class="inspector-section">
          <h3>Reflections</h3>
          <label class="inspector-field">Reflection Source
            <select
              aria-label="Reflection Source"
              value={activeObject.reflectionSourceId ?? ''}
              on:change={(event) => onReflectionSourceAssign(
                activeObject.id,
                event.currentTarget.value ? event.currentTarget.value as SceneObjectId : null,
              )}
            >
              <option value="">Automatic</option>
              {#each reflectionSources as source (source.id)}
                <option value={source.id}>{source.name} · {source.source.kind === 'reflection-probe' ? source.source.shape : ''}</option>
              {/each}
            </select>
          </label>
          <p class="inspector-note">Automatic chooses the highest-priority containing sphere. Planar reflections must be assigned explicitly.</p>
        </section>
      {/if}

      {#if activeObject.materialSlots.length > 0}
        <section class="inspector-section">
          <h3>Materials</h3>
          {#each activeObject.materialSlots as materialSlot (materialSlot.slot)}
            <div class="material-slot">
              <div class="material-slot-heading">
                <strong>Slot {materialSlot.slot + 1}</strong>
                <span>{materialSlot.name}</span>
              </div>
              <label class="material-slot-assignment">
                <span>Assigned material</span>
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
              </label>
              {#if materialSlot.materialId}
                <div class="material-slot-actions">
                  <button
                    aria-label={`Edit material slot ${materialSlot.slot + 1}`}
                    on:click={() => onOpenMaterial(activeObject.id, materialSlot.materialId!)}
                  ><Icon name="material" /> Edit material</button>
                  <button
                    aria-label={`Make material slot ${materialSlot.slot + 1} unique`}
                    disabled={materialUseCount(materialSlot.materialId) <= 1}
                    on:click={() => onMakeMaterialUnique(activeObject.id, materialSlot.slot, materialSlot.materialId!)}
                    title={materialUseCount(materialSlot.materialId) <= 1 ? 'This material is already unique' : 'Duplicate this shared material for this slot'}
                  ><Icon name="copy" /> Make unique</button>
                </div>
              {/if}
            </div>
          {/each}
        </section>
      {/if}
    {/if}
  </div>
</aside>
