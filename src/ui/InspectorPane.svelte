<script lang="ts">
import type {
  MaterialAssetId,
  SceneObjectId,
} from '../project/ids.js';
import type {
  ProjectDocument,
  ProjectSceneObjectV1,
  ProjectTransformV1,
} from '../project/types.js';
import {
  TERRAIN_SELECTION_ID,
  activeSelectionId,
  type ViewportToolMode,
  type WorkspaceSelectionId,
} from './workspace/store.js';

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
</script>

<aside class="editor-panel inspector-pane" aria-label="Inspector">
  <header class="editor-panel-header">
    <div>
      <span>Properties</span>
      <h2>Inspector</h2>
    </div>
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
        <p class="inspector-note">Terrain is selectable but cannot be transformed.</p>
        <div class="inspector-readout"><span>Topology</span><strong>{project.terrain.kind}</strong></div>
        <div class="inspector-readout"><span>Size</span><strong>{project.terrain.size[0]} × {project.terrain.size[1]} m</strong></div>
        <div class="inspector-readout"><span>Height</span><strong>{project.terrain.height} m</strong></div>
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
                >Edit</button>
              {/if}
            </div>
          {/each}
        </section>
      {/if}
    {/if}
  </div>
</aside>
