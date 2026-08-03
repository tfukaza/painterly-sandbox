import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runtimeId } from '../src/project/ids.js';
import {
  PROJECT_ASSET_DRAG_MIME,
  projectAssetDragKind,
  projectAssetIdFromDragPayload,
  readProjectAssetDrag,
  writeProjectAssetDrag,
} from '../src/ui/assets/drag.js';

function transferStub(): DataTransfer {
  const values = new Map<string, string>();
  return {
    effectAllowed: 'uninitialized',
    get types() { return [...values.keys()]; },
    setData(type: string, value: string) { values.set(type, value); },
    getData(type: string) { return values.get(type) ?? ''; },
  } as unknown as DataTransfer;
}

describe('project asset drag payloads', () => {
  it('round-trips placeable, assignable, and movable assets', () => {
    const payloads = [
      { kind: 'builtin', builtin: 'cube' },
      { kind: 'model', assetId: runtimeId('model', 'train') },
      { kind: 'material', assetId: runtimeId('material', 'stone') },
      { kind: 'folder', folderId: runtimeId('asset-folder', 'props') },
    ] as const;
    for (const payload of payloads) {
      const transfer = transferStub();
      writeProjectAssetDrag(transfer, payload);
      assert.equal(transfer.effectAllowed, 'copyMove');
      assert.equal(transfer.types.includes(PROJECT_ASSET_DRAG_MIME), true);
      assert.deepEqual(readProjectAssetDrag(transfer), payload);
      assert.equal(projectAssetDragKind(transfer), payload.kind);
    }
    assert.equal(projectAssetIdFromDragPayload(payloads[1]), 'model:train');
    assert.equal(projectAssetIdFromDragPayload(payloads[0]), null);
  });

  it('rejects malformed payloads', () => {
    const transfer = transferStub();
    transfer.setData(PROJECT_ASSET_DRAG_MIME, '{"kind":"model","assetId":"not-an-id"}');
    assert.equal(readProjectAssetDrag(transfer), null);
  });
});
