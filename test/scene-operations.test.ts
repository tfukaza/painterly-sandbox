import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import {
  runtimeId,
  type ModelAssetId,
  type SceneObjectId,
} from '../src/project/ids.js';
import {
  childObjectIds,
  createModelSceneObject,
  deleteSceneObjects,
  duplicateSceneObjects,
  groupSceneObjects,
  moveSceneObjects,
  reparentSceneObjects,
  sceneDescendantIds,
  ungroupSceneObject,
} from '../src/project/scene-operations.js';
import type { ProjectDocument } from '../src/project/types.js';
import { validateProjectDocument } from '../src/project/validate.js';

function ids(...values: string[]): () => SceneObjectId {
  let index = 0;
  return () => runtimeId('object', values[index++]!);
}

const EMPTY_GLB_BASE64 = 'Z2xURgIAAAAMAAAA';

function addModelAsset(
  project: ProjectDocument,
  localId: string,
  name: string,
): ModelAssetId {
  const id = runtimeId('model', localId);
  project.models.assets[id] = {
    id,
    name,
    fileName: `${localId}.glb`,
    format: 'glb',
    byteLength: 12,
    contentBase64: EMPTY_GLB_BASE64,
    materialSlots: [{ slot: 0, name: 'Surface' }],
  };
  return id;
}

function addModelObject(
  project: ProjectDocument,
  localId: string,
  name: string,
  position: [number, number, number] = [0, 0, 0],
): SceneObjectId {
  const assetId = addModelAsset(project, localId, name);
  return createModelSceneObject(
    project.scene,
    assetId,
    name,
    position,
    ids(`${localId}-object`),
    project.models.assets[assetId]!.materialSlots,
  ).selectedIds[0]!;
}

describe('scene object operations', () => {
  it('groups and ungroups without changing world transforms', () => {
    const project = createDefaultProject();
    const scene = project.scene;
    const selected = [
      addModelObject(project, 'arch', 'Arch', [1, 0, 0]),
      addModelObject(project, 'column', 'Column', [3, 0, 0]),
    ];
    const before = selected.map((id) => structuredClone(scene.objects[id]!.transform));
    const grouped = groupSceneObjects(scene, selected, ids('group-a'));

    assert.equal(grouped.changed, true);
    assert.deepEqual(grouped.selectedIds, [runtimeId('object', 'group-a')]);
    assert.deepEqual(childObjectIds(scene, grouped.selectedIds[0]!), selected);
    assert.deepEqual(
      selected.map((id) => scene.objects[id]!.transform),
      before,
    );
    assert.equal(validateProjectDocument(project).ok, true);

    const ungrouped = ungroupSceneObject(scene, grouped.selectedIds[0]!);
    assert.deepEqual(ungrouped.selectedIds, selected);
    assert.equal(scene.objects[grouped.selectedIds[0]!], undefined);
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('duplicates and deletes whole subtrees with fresh ids', () => {
    const project = createDefaultProject();
    const scene = project.scene;
    const arch = addModelObject(project, 'arch', 'Arch');
    const column = addModelObject(project, 'column', 'Column');
    const group = groupSceneObjects(
      scene,
      [arch, column],
      ids('source-group'),
    ).selectedIds[0]!;
    const duplicate = duplicateSceneObjects(
      scene,
      [group],
      ids('copy-group', 'copy-sphere', 'copy-cube'),
    );

    assert.deepEqual(duplicate.selectedIds, [runtimeId('object', 'copy-group')]);
    assert.equal(sceneDescendantIds(scene, duplicate.selectedIds[0]!).length, 2);
    assert.equal(scene.objects[duplicate.selectedIds[0]!]!.name, 'Group copy');
    assert.equal(validateProjectDocument(project).ok, true);

    assert.equal(deleteSceneObjects(scene, duplicate.selectedIds).changed, true);
    assert.equal(scene.objects[runtimeId('object', 'copy-group')], undefined);
    assert.equal(scene.objects[runtimeId('object', 'copy-sphere')], undefined);
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('reparents safely, rejects cycles, and reorders siblings', () => {
    const project = createDefaultProject();
    const scene = project.scene;
    const child = addModelObject(project, 'arch', 'Arch');
    const group = groupSceneObjects(
      scene,
      [child],
      ids('parent-group'),
    ).selectedIds[0]!;

    assert.equal(reparentSceneObjects(scene, [group], child).changed, false);
    assert.equal(reparentSceneObjects(scene, [child], null, 0).changed, true);
    assert.equal(scene.objects[child]!.parentId, null);
    assert.equal(moveSceneObjects(scene, [child], 1).changed, true);
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('creates imported models from a library asset at a requested point', () => {
    const project = createDefaultProject();
    const assetId = addModelAsset(project, 'placed-cube', 'Placed cube');
    const created = createModelSceneObject(
      project.scene,
      assetId,
      'Placed cube',
      [12, 0, -7],
      ids('placed-cube'),
      project.models.assets[assetId]!.materialSlots,
    );
    const object = project.scene.objects[created.selectedIds[0]!]!;

    assert.deepEqual(object.transform.position, [12, 0, -7]);
    assert.deepEqual(object.source, { kind: 'model', assetId });
    assert.deepEqual(object.materialSlots, [
      { slot: 0, name: 'Surface', materialId: null },
    ]);
    assert.equal(validateProjectDocument(project).ok, true);
  });
});
