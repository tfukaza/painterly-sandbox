<script lang="ts">
import type { SceneObjectId } from '../project/ids.js';
import {
  BUILTIN_SCENE_OBJECT_KINDS,
  type BuiltinSceneObjectKind,
  type ProjectSceneObjectV1,
  type ProjectSceneV1,
} from '../project/types.js';
import { childObjectIds } from '../project/scene-operations.js';
import {
  TERRAIN_SELECTION_ID,
  type WorkspaceSelectionId,
} from './workspace/store.js';

interface OutlinerRow {
  object: ProjectSceneObjectV1;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

export let scene: ProjectSceneV1;
export let selectedIds: readonly WorkspaceSelectionId[] = [];
export let onSelect: (id: WorkspaceSelectionId, event: MouseEvent) => void;
export let onVisibility: (id: SceneObjectId, visible: boolean) => void;
export let onDuplicate: () => void;
export let onDelete: () => void;
export let onGroup: () => void;
export let onUngroup: () => void;
export let onMove: (direction: -1 | 1) => void;
export let onReparent: (parentId: SceneObjectId | null) => void;
export let onAdd: (builtin: BuiltinSceneObjectKind) => void;

let collapsedIds = new Set<SceneObjectId>();
let addKind = '';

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

function addSelected(): void {
  if (!BUILTIN_SCENE_OBJECT_KINDS.includes(addKind as BuiltinSceneObjectKind)) return;
  onAdd(addKind as BuiltinSceneObjectKind);
  addKind = '';
}

function objectKind(object: ProjectSceneObjectV1): string {
  return object.source.kind === 'group' ? 'group' : object.source.builtin;
}

$: rows = flattenScene(scene);
$: activeId = selectedIds.at(-1);
$: activeObject = activeId?.startsWith('object:')
  ? scene.objects[activeId]
  : undefined;
$: canUngroup = activeObject?.source.kind === 'group';
</script>

<aside class="editor-panel outliner-pane" aria-label="Outliner">
  <header class="editor-panel-header">
    <div>
      <span>Scene</span>
      <h2>Outliner</h2>
    </div>
    <output aria-label="Scene object count">{rows.length + 1}</output>
  </header>

  <div class="outliner-actions" aria-label="Scene object actions">
    <select bind:value={addKind} aria-label="Built-in object catalog">
      <option value="">Add object…</option>
      {#each BUILTIN_SCENE_OBJECT_KINDS as kind}
        <option value={kind}>{kind}</option>
      {/each}
    </select>
    <button disabled={!addKind} aria-label="Add selected built-in" on:click={addSelected}>＋</button>
    <button disabled={!activeObject} aria-label="Duplicate selection" title="Duplicate (Ctrl/Cmd+D)" on:click={onDuplicate}>⧉</button>
    <button disabled={!activeObject} aria-label="Delete selection" title="Delete" on:click={onDelete}>−</button>
    <button disabled={!activeObject} aria-label="Group selection" title="Group (Ctrl/Cmd+G)" on:click={onGroup}>G</button>
    <button disabled={!canUngroup} aria-label="Ungroup selection" on:click={onUngroup}>U</button>
    <button disabled={!activeObject} aria-label="Move object up" on:click={() => onMove(-1)}>↑</button>
    <button disabled={!activeObject} aria-label="Move object down" on:click={() => onMove(1)}>↓</button>
  </div>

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
</aside>
