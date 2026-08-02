import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { get } from 'svelte/store';
import { runtimeId } from '../src/project/ids.js';
import {
  activeSelectionId,
  applySelectionIntent,
  createWorkspaceStore,
  selectionIntentFromModifiers,
} from '../src/ui/workspace/store.js';

const cube = runtimeId('object', 'cube');
const sphere = runtimeId('object', 'sphere');
const train = runtimeId('object', 'train');

describe('workspace state', () => {
  it('keeps an ordered set whose last item is active', () => {
    assert.deepEqual(applySelectionIntent([cube], [sphere], 'extend'), [cube, sphere]);
    assert.deepEqual(
      applySelectionIntent([cube, sphere], [cube], 'extend'),
      [sphere, cube],
    );
    assert.deepEqual(
      applySelectionIntent([cube, sphere], [cube], 'toggle'),
      [sphere],
    );
    assert.deepEqual(applySelectionIntent([cube], [train], 'replace'), [train]);
  });

  it('maps conventional selection modifiers', () => {
    assert.equal(selectionIntentFromModifiers({}), 'replace');
    assert.equal(selectionIntentFromModifiers({ shiftKey: true }), 'extend');
    assert.equal(selectionIntentFromModifiers({ ctrlKey: true }), 'toggle');
    assert.equal(selectionIntentFromModifiers({ metaKey: true }), 'toggle');
  });

  it('keeps tool and asset editor state outside the project document', () => {
    const store = createWorkspaceStore();
    store.select(cube);
    store.select(sphere, 'extend');
    assert.equal(activeSelectionId(get(store)), sphere);

    store.setToolMode('move');
    store.cancelTool();
    assert.equal(get(store).toolMode, 'select');

    store.openAssetEditor({
      kind: 'material',
      assetId: runtimeId('material', 'paint'),
      sourceObjectId: sphere,
    });
    assert.equal(get(store).assetEditor.collapsed, false);
    store.setAssetEditorCollapsed(true);
    assert.equal(get(store).assetEditor.collapsed, true);
    store.closeAssetEditor();
    assert.equal(get(store).assetEditor.target, null);
  });

  it('prunes deleted scene ids without disturbing order', () => {
    const store = createWorkspaceStore({ selectedIds: [cube, sphere, train] });
    store.pruneSelection(new Set([cube, train]));
    assert.deepEqual(get(store).selectedIds, [cube, train]);
  });
});
