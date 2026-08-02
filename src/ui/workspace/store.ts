import { get, writable, type Readable } from 'svelte/store';
import type {
  MaterialAssetId,
  ScatterAssetId,
  SceneObjectId,
} from '../../project/ids.js';

export const TERRAIN_SELECTION_ID = 'terrain:main' as const;

export type WorkspaceSelectionId =
  | SceneObjectId
  | typeof TERRAIN_SELECTION_ID;
export type SelectionIntent = 'replace' | 'extend' | 'toggle';
export type ViewportToolMode =
  | 'select'
  | 'move'
  | 'rotate'
  | 'scale'
  | 'sculpt'
  | 'paint'
  | 'hole'
  | 'place';

export type AssetEditorTarget =
  | {
      kind: 'material';
      assetId: MaterialAssetId;
      sourceObjectId: SceneObjectId | null;
    }
  | { kind: 'scatter'; assetId: ScatterAssetId };

export interface WorkspaceState {
  selectedIds: WorkspaceSelectionId[];
  toolMode: ViewportToolMode;
  assetEditor: {
    target: AssetEditorTarget | null;
    collapsed: boolean;
  };
}

export interface SelectionModifiers {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export interface WorkspaceStore extends Readable<WorkspaceState> {
  current(): WorkspaceState;
  select(id: WorkspaceSelectionId, intent?: SelectionIntent): void;
  selectMany(ids: readonly WorkspaceSelectionId[], intent?: SelectionIntent): void;
  clearSelection(): void;
  pruneSelection(validIds: ReadonlySet<WorkspaceSelectionId>): void;
  setToolMode(mode: ViewportToolMode): void;
  cancelTool(): void;
  openAssetEditor(target: AssetEditorTarget): void;
  setAssetEditorCollapsed(collapsed: boolean): void;
  closeAssetEditor(): void;
}

export function selectionIntentFromModifiers(
  modifiers: SelectionModifiers,
): SelectionIntent {
  if (modifiers.ctrlKey || modifiers.metaKey) return 'toggle';
  if (modifiers.shiftKey) return 'extend';
  return 'replace';
}

function appendAsActive(
  selection: readonly WorkspaceSelectionId[],
  id: WorkspaceSelectionId,
): WorkspaceSelectionId[] {
  return [...selection.filter((selected) => selected !== id), id];
}

export function applySelectionIntent(
  selection: readonly WorkspaceSelectionId[],
  ids: readonly WorkspaceSelectionId[],
  intent: SelectionIntent,
): WorkspaceSelectionId[] {
  const uniqueIds = [...new Set(ids)];
  if (intent === 'replace') return uniqueIds;
  if (intent === 'extend') {
    return uniqueIds.reduce(
      (next, id) => appendAsActive(next, id),
      [...selection],
    );
  }
  const next = [...selection];
  for (const id of uniqueIds) {
    const index = next.indexOf(id);
    if (index >= 0) next.splice(index, 1);
    else next.push(id);
  }
  return next;
}

export function activeSelectionId(
  state: { readonly selectedIds: readonly WorkspaceSelectionId[] },
): WorkspaceSelectionId | null {
  return state.selectedIds.at(-1) ?? null;
}

export function createWorkspaceStore(
  initial: Partial<WorkspaceState> = {},
): WorkspaceStore {
  const state = writable<WorkspaceState>({
    selectedIds: [...(initial.selectedIds ?? [])],
    toolMode: initial.toolMode ?? 'select',
    assetEditor: structuredClone(
      initial.assetEditor ?? { target: null, collapsed: true },
    ),
  });

  const updateSelection = (
    ids: readonly WorkspaceSelectionId[],
    intent: SelectionIntent,
  ): void => {
    state.update((current) => ({
      ...current,
      selectedIds: applySelectionIntent(current.selectedIds, ids, intent),
    }));
  };

  return {
    subscribe: state.subscribe,
    current: () => get(state),
    select: (id, intent = 'replace') => updateSelection([id], intent),
    selectMany: (ids, intent = 'replace') => updateSelection(ids, intent),
    clearSelection: () =>
      state.update((current) => ({ ...current, selectedIds: [] })),
    pruneSelection(validIds) {
      state.update((current) => ({
        ...current,
        selectedIds: current.selectedIds.filter((id) => validIds.has(id)),
      }));
    },
    setToolMode: (toolMode) =>
      state.update((current) => ({ ...current, toolMode })),
    cancelTool: () =>
      state.update((current) => ({ ...current, toolMode: 'select' })),
    openAssetEditor: (target) =>
      state.update((current) => ({
        ...current,
        assetEditor: { target: structuredClone(target), collapsed: false },
      })),
    setAssetEditorCollapsed: (collapsed) =>
      state.update((current) => ({
        ...current,
        assetEditor: { ...current.assetEditor, collapsed },
      })),
    closeAssetEditor: () =>
      state.update((current) => ({
        ...current,
        assetEditor: { target: null, collapsed: true },
      })),
  };
}

export const workspaceStore = createWorkspaceStore();
