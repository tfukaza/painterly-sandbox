<script lang="ts">
import { tick } from 'svelte';
import type { SceneObjectId } from '../project/ids.js';
import {
  type ProjectSceneObjectV1,
  type ProjectSceneV1,
} from '../project/types.js';
import { childObjectIds } from '../project/scene-operations.js';
import type { WorkspaceSelectionId } from './workspace/store.js';
import Icon from './Icon.svelte';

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
export let onAddReflectionProbe: (shape: 'sphere' | 'planar') => void;
export let onFrame: (target: WorkspaceSelectionId | null) => void;

let collapsedIds = new Set<SceneObjectId>();
let contextMenu: { objectId: SceneObjectId; x: number; y: number } | null = null;
let contextMenuElement: HTMLDivElement;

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
  if (object.source.kind === 'terrain') return 'heightfield';
  if (object.source.kind === 'reflection-probe')
    return object.source.shape === 'sphere' ? 'reflection probe' : 'planar reflection';
  return object.source.kind === 'builtin' ? object.source.builtin : 'model';
}

function objectIcon(object: ProjectSceneObjectV1): 'folder-open' | 'box' | 'terrain' | 'circle' | 'material' {
  if (object.source.kind === 'group') return 'folder-open';
  if (object.source.kind === 'terrain') return 'terrain';
  if (object.source.kind === 'reflection-probe')
    return object.source.shape === 'sphere' ? 'circle' : 'material';
  return 'box';
}

$: rows = flattenScene(scene);
$: activeId = selectedIds.at(-1);
$: activeObject = activeId?.startsWith('object:')
  ? scene.objects[activeId]
  : undefined;
$: canUngroup = activeObject?.source.kind === 'group';

async function openContextMenu(event: MouseEvent, objectId: SceneObjectId): Promise<void> {
  event.preventDefault();
  event.stopPropagation();
  if (!selectedIds.includes(objectId)) onSelect(objectId, event);
  contextMenu = {
    objectId,
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 208)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 292)),
  };
  await tick();
  contextMenuElement?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
}

function closeContextMenu(): void {
  contextMenu = null;
}

function runContextAction(action: () => void): void {
  closeContextMenu();
  action();
}

function handleWindowPointerDown(event: PointerEvent): void {
  if (!contextMenu) return;
  if (event.target instanceof Element && event.target.closest('.editor-context-menu')) return;
  closeContextMenu();
}

function handleWindowKeydown(event: KeyboardEvent): void {
  if (!contextMenu || event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  closeContextMenu();
}
</script>

<svelte:window on:pointerdown={handleWindowPointerDown} on:keydown={handleWindowKeydown} on:blur={closeContextMenu} />

<aside class="editor-panel outliner-pane" aria-label="Outliner">
  <h2 class="visually-hidden">Scene</h2>
  <div class="outliner-add-row" aria-label="Add scene reflection source">
    <button title="Add sphere reflection probe" on:click={() => onAddReflectionProbe('sphere')}><Icon name="circle" /> Sphere Probe</button>
    <button title="Add planar reflection" on:click={() => onAddReflectionProbe('planar')}><Icon name="material" /> Planar Mirror</button>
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
        aria-keyshortcuts="F"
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
        on:dblclick={() => onFrame(row.object.id)}
        on:contextmenu={(event) => void openContextMenu(event, row.object.id)}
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
        >{#if row.hasChildren}<Icon name={row.expanded ? 'chevron-down' : 'chevron-right'} />{:else}<Icon name={objectIcon(row.object)} />{/if}</button>
        <span class="outliner-name">{row.object.name}</span>
        <span class="outliner-kind">{objectKind(row.object)}</span>
        <button
          class="outliner-visibility"
          class:active={row.object.visible}
          aria-label={`${row.object.visible ? 'Hide' : 'Show'} ${row.object.name}`}
          aria-pressed={row.object.visible}
          title={`${row.object.visible ? 'Hide' : 'Show'} ${row.object.name}`}
          on:click|stopPropagation={() => onVisibility(row.object.id, !row.object.visible)}
        ><Icon name={row.object.visible ? 'eye' : 'eye-off'} /></button>
      </div>
    {/each}
  </div>
</aside>

{#if contextMenu}
  <div
    bind:this={contextMenuElement}
    class="editor-context-menu scene-context-menu"
    role="menu"
    aria-label={`${scene.objects[contextMenu.objectId]?.name ?? 'Scene object'} actions`}
    style={`left: ${contextMenu.x}px; top: ${contextMenu.y}px`}
  >
    <button role="menuitem" on:click={() => runContextAction(() => onFrame(null))}><Icon name="camera" /><span>Frame selection</span><kbd>F</kbd></button>
    <div class="editor-context-menu-separator" role="separator"></div>
    <button role="menuitem" on:click={() => runContextAction(onDuplicate)}><Icon name="copy" /><span>Duplicate</span><kbd>⌘D</kbd></button>
    <button role="menuitem" on:click={() => runContextAction(onGroup)}><Icon name="group" /><span>Group selection</span><kbd>⌘G</kbd></button>
    <button role="menuitem" disabled={!canUngroup} on:click={() => runContextAction(onUngroup)}><Icon name="ungroup" /><span>Ungroup</span></button>
    <div class="editor-context-menu-separator" role="separator"></div>
    <button role="menuitem" on:click={() => runContextAction(() => onMove(-1))}><Icon name="arrow-up" /><span>Move up</span></button>
    <button role="menuitem" on:click={() => runContextAction(() => onMove(1))}><Icon name="arrow-down" /><span>Move down</span></button>
    <div class="editor-context-menu-separator" role="separator"></div>
    <button class="danger" role="menuitem" on:click={() => runContextAction(onDelete)}><Icon name="trash" /><span>Delete</span><kbd>⌫</kbd></button>
  </div>
{/if}
