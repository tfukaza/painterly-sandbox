import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import {
  BUILTIN_SCENE_OBJECT_IDS,
  runtimeId,
  type SceneObjectId,
} from '../src/project/ids.js';
import {
  childObjectIds,
  createBuiltinSceneObject,
  deleteSceneObjects,
  duplicateSceneObjects,
  groupSceneObjects,
  moveSceneObjects,
  reparentSceneObjects,
  sceneDescendantIds,
  ungroupSceneObject,
} from '../src/project/scene-operations.js';
import { validateProjectDocument } from '../src/project/validate.js';

function ids(...values: string[]): () => SceneObjectId {
  let index = 0;
  return () => runtimeId('object', values[index++]!);
}

describe('scene object operations', () => {
  it('groups and ungroups without changing world transforms', () => {
    const project = createDefaultProject();
    const scene = project.scene;
    const selected = [
      BUILTIN_SCENE_OBJECT_IDS.specularSphere,
      BUILTIN_SCENE_OBJECT_IDS.specularCube,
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
    const group = groupSceneObjects(
      scene,
      [
        BUILTIN_SCENE_OBJECT_IDS.specularSphere,
        BUILTIN_SCENE_OBJECT_IDS.specularCube,
      ],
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
    const group = groupSceneObjects(
      scene,
      [BUILTIN_SCENE_OBJECT_IDS.specularSphere],
      ids('parent-group'),
    ).selectedIds[0]!;
    const child = BUILTIN_SCENE_OBJECT_IDS.specularSphere;

    assert.equal(reparentSceneObjects(scene, [group], child).changed, false);
    assert.equal(reparentSceneObjects(scene, [child], null, 0).changed, true);
    assert.equal(scene.objects[child]!.parentId, null);
    assert.equal(moveSceneObjects(scene, [child], 1).changed, true);
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('creates built-ins from the catalog template at a requested point', () => {
    const project = createDefaultProject();
    const created = createBuiltinSceneObject(
      project.scene,
      'specular-cube',
      [12, 0, -7],
      ids('placed-cube'),
    );
    const object = project.scene.objects[created.selectedIds[0]!]!;

    assert.deepEqual(object.transform.position, [12, 0, -7]);
    assert.equal(object.source.kind, 'builtin');
    assert.deepEqual(
      object.materialSlots,
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.specularCube]!.materialSlots,
    );
    assert.equal(validateProjectDocument(project).ok, true);
  });
});
