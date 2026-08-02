import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import {
  base64ToBytes,
  createModelAssetFromBytes,
  inspectGlb,
  modelAssetBytes,
  modelNameFromFileName,
  uniqueModelName,
} from '../src/project/model-assets.js';
import { createModelSceneObject } from '../src/project/scene-operations.js';
import { loadProjectRecovery, saveProjectRecovery } from '../src/project/persist.js';
import { validateProjectDocument } from '../src/project/validate.js';

function glbHeader(length = 12): Uint8Array {
  const bytes = new Uint8Array(length);
  bytes.set([0x67, 0x6c, 0x54, 0x46]);
  new DataView(bytes.buffer).setUint32(4, 2, true);
  new DataView(bytes.buffer).setUint32(8, length, true);
  return bytes;
}

describe('project model assets', () => {
  it('validates GLB headers and round-trips copied bytes through base64', () => {
    const bytes = glbHeader();
    assert.deepEqual(inspectGlb(bytes), { version: 2, declaredLength: 12, materialSlots: [] });
    const asset = createModelAssetFromBytes('Props/Old Oak.GLB', bytes, {
      idFactory: () => runtimeId('model', 'old-oak'),
    });
    assert.equal(asset.name, 'Old Oak');
    assert.equal(asset.fileName, 'Old Oak.GLB');
    assert.deepEqual(modelAssetBytes(asset), bytes);
    assert.deepEqual(base64ToBytes(asset.contentBase64), bytes);
  });

  it('rejects malformed, mismatched, and non-GLB files with actionable errors', () => {
    assert.throws(
      () => createModelAssetFromBytes('tree.gltf', glbHeader()),
      /Choose a \.glb file/,
    );
    assert.throws(() => inspectGlb(new Uint8Array(11)), /12-byte header/);
    const wrongMagic = glbHeader();
    wrongMagic[0] = 0;
    assert.throws(() => inspectGlb(wrongMagic), /not a GLB/);
    const wrongLength = glbHeader();
    new DataView(wrongLength.buffer).setUint32(8, 99, true);
    assert.throws(() => inspectGlb(wrongLength), /declares 99 bytes/);
  });

  it('derives readable unique names without changing stable asset ids', () => {
    assert.equal(modelNameFromFileName('C:\\models\\Birch.glb'), 'Birch');
    assert.equal(uniqueModelName('Birch', ['birch', 'Birch 2']), 'Birch 3');
  });

  it('validates model references and creates placeable model instances', () => {
    const project = createDefaultProject();
    const asset = createModelAssetFromBytes('arch.glb', glbHeader(), {
      idFactory: () => runtimeId('model', 'arch'),
    });
    project.models.assets[asset.id] = asset;
    const objectId = runtimeId('object', 'arch-instance');
    const result = createModelSceneObject(
      project.scene,
      asset.id,
      asset.name,
      [4, 0, -2],
      () => objectId,
    );
    assert.deepEqual(result.selectedIds, [objectId]);
    assert.deepEqual(project.scene.objects[objectId]?.source, {
      kind: 'model',
      assetId: asset.id,
    });
    assert.deepEqual(project.scene.objects[objectId]?.transform.position, [4, 0, -2]);
    assert.equal(validateProjectDocument(project).ok, true);

    delete project.models.assets[asset.id];
    const invalid = validateProjectDocument(project);
    assert.equal(invalid.ok, false);
    if (!invalid.ok)
      assert.ok(invalid.issues.some((issue) => issue.includes('references missing model')));
  });

  it('keeps copied model bytes and scene references in recovery snapshots', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    };
    const project = createDefaultProject();
    const asset = createModelAssetFromBytes('bridge.glb', glbHeader(), {
      idFactory: () => runtimeId('model', 'bridge'),
    });
    project.models.assets[asset.id] = asset;
    createModelSceneObject(
      project.scene,
      asset.id,
      asset.name,
      [1, 0, 2],
      () => runtimeId('object', 'bridge-instance'),
    );

    assert.equal(saveProjectRecovery(project, storage).ok, true);
    const loaded = loadProjectRecovery(storage);
    assert.equal(loaded.status, 'loaded');
    if (loaded.status === 'loaded') assert.deepEqual(loaded.project, project);
  });
});
