import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assetFolderAncestors,
  assetFolderIsEmpty,
  createAssetFolder,
  deleteEmptyAssetFolder,
  moveAssetToFolder,
  orderedAssetFolders,
  renameAssetFolder,
} from '../src/project/asset-library.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { runtimeId } from '../src/project/ids.js';
import { migrateProjectDocument } from '../src/project/migrations.js';
import { createBuiltinMeshSceneObject } from '../src/project/scene-operations.js';

describe('project asset library', () => {
  it('creates nested folders, keeps sibling names unique, and moves assets', () => {
    const project = createDefaultProject();
    const library = project.assetLibrary;
    const props = createAssetFolder(
      library,
      'Props',
      null,
      () => runtimeId('asset-folder', 'props'),
    );
    const props2 = createAssetFolder(
      library,
      'Props',
      null,
      () => runtimeId('asset-folder', 'props-2'),
    );
    const nature = createAssetFolder(
      library,
      'Nature',
      props,
      () => runtimeId('asset-folder', 'nature'),
    );
    assert.equal(library.folders[props!]!.name, 'Props');
    assert.equal(library.folders[props2!]!.name, 'Props 2');
    assert.equal(orderedAssetFolders(library).find((folder) => folder.id === nature)?.depth, 1);
    assert.deepEqual(
      assetFolderAncestors(library, nature!).map((folder) => folder.name),
      ['Props', 'Nature'],
    );

    const materialId = Object.values(project.materials.assets)[0]!.id;
    assert.equal(moveAssetToFolder(library, materialId, nature), true);
    assert.equal(assetFolderIsEmpty(library, nature!), false);
    assert.equal(deleteEmptyAssetFolder(library, nature!), false);
    assert.equal(moveAssetToFolder(library, materialId, null), true);
    assert.equal(renameAssetFolder(library, nature!, 'Plants'), true);
    assert.equal(deleteEmptyAssetFolder(library, nature!), true);
  });

  it('migrates v8 projects to an empty persisted asset library', () => {
    const legacy = createDefaultProject() as unknown as Record<string, unknown>;
    legacy.formatVersion = 8;
    delete legacy.assetLibrary;
    const migrated = migrateProjectDocument(legacy);
    assert.equal(migrated.ok, true);
    if (!migrated.ok) return;
    assert.equal(migrated.migratedFrom, 8);
    assert.deepEqual(migrated.project.assetLibrary, {
      version: 1,
      folders: {},
      assetFolders: {},
    });
  });
});

describe('built-in mesh assets', () => {
  it('creates cube, sphere, and cylinder objects with an assignable IBR slot', () => {
    const project = createDefaultProject();
    for (const kind of ['cube', 'sphere', 'cylinder'] as const) {
      const result = createBuiltinMeshSceneObject(
        project.scene,
        kind,
        kind,
        [1, 2, 3],
        () => runtimeId('object', `test-${kind}`),
      );
      const object = project.scene.objects[result.selectedIds[0]!]!;
      assert.deepEqual(object.source, { kind: 'builtin', builtin: kind });
      assert.deepEqual(object.transform.position, [1, 2, 3]);
      assert.equal(object.materialSlots[0]!.materialId, 'material:ibr-diffuse');
    }
  });
});
