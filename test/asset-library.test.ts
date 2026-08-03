import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assetFolderAncestors,
  assetFolderIsEmpty,
  createAssetFolder,
  deleteEmptyAssetFolder,
  duplicateAssetLibraryItems,
  moveAssetLibraryItems,
  moveAssetFolder,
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

  it('moves folders without allowing cycles', () => {
    const library = createDefaultProject().assetLibrary;
    const props = createAssetFolder(
      library,
      'Props',
      null,
      () => runtimeId('asset-folder', 'props'),
    )!;
    const nature = createAssetFolder(
      library,
      'Nature',
      props,
      () => runtimeId('asset-folder', 'nature'),
    )!;
    const rocks = createAssetFolder(
      library,
      'Rocks',
      null,
      () => runtimeId('asset-folder', 'rocks'),
    )!;

    assert.equal(moveAssetFolder(library, rocks, props), true);
    assert.equal(library.folders[rocks]!.parentId, props);
    assert.equal(moveAssetFolder(library, props, nature), false);
    assert.equal(moveAssetFolder(library, props, props), false);
    assert.equal(library.folders[props]!.parentId, null);
    assert.equal(moveAssetFolder(library, nature, null), true);
    assert.equal(library.folders[nature]!.parentId, null);
  });

  it('moves an ordered multi-selection as one library operation', () => {
    const project = createDefaultProject();
    const folder = createAssetFolder(
      project.assetLibrary,
      'Materials',
      null,
      () => runtimeId('asset-folder', 'materials'),
    )!;
    const materialId = Object.values(project.materials.assets)[0]!.id;
    const particleId = project.scatter.activeAssetId;

    assert.equal(moveAssetLibraryItems(project.assetLibrary, [
      { kind: 'asset', id: materialId },
      { kind: 'asset', id: particleId },
    ], folder), true);
    assert.equal(project.assetLibrary.assetFolders[materialId], folder);
    assert.equal(project.assetLibrary.assetFolders[particleId], folder);
  });

  it('copies folder trees and every asset type with fresh ids', () => {
    const project = createDefaultProject();
    const sourceFolder = createAssetFolder(
      project.assetLibrary,
      'Look development',
      null,
      () => runtimeId('asset-folder', 'look-dev'),
    )!;
    const nestedFolder = createAssetFolder(
      project.assetLibrary,
      'Particles',
      sourceFolder,
      () => runtimeId('asset-folder', 'particles'),
    )!;
    const materialId = Object.values(project.materials.assets)[0]!.id;
    const particleId = project.scatter.activeAssetId;
    const modelId = runtimeId('model', 'tree');
    const textureId = runtimeId('texture', 'bark');
    project.models.assets[modelId] = {
      id: modelId,
      name: 'Tree',
      fileName: 'tree.glb',
      format: 'glb',
      byteLength: 3,
      contentBase64: 'AAEC',
      materialSlots: [],
    };
    project.textures.assets[textureId] = {
      id: textureId,
      name: 'Bark',
      fileName: 'bark.png',
      mimeType: 'image/png',
      byteLength: 3,
      width: 1,
      height: 1,
      contentBase64: 'AAEC',
    };
    moveAssetToFolder(project.assetLibrary, materialId, sourceFolder);
    moveAssetToFolder(project.assetLibrary, modelId, sourceFolder);
    moveAssetToFolder(project.assetLibrary, textureId, sourceFolder);
    moveAssetToFolder(project.assetLibrary, particleId, nestedFolder);

    const copied = duplicateAssetLibraryItems(project, [
      { kind: 'folder', id: sourceFolder },
      // Search results can expose descendants; normalization must avoid a second copy.
      { kind: 'asset', id: particleId },
    ], null, {
      folder: (() => {
        const ids = [runtimeId('asset-folder', 'look-dev-copy'), runtimeId('asset-folder', 'particles-copy')];
        return () => ids.shift()!;
      })(),
      material: () => runtimeId('material', 'diffuse-copy'),
      scatter: () => runtimeId('scatter', 'meadow-copy'),
      model: () => runtimeId('model', 'tree-copy'),
      texture: () => runtimeId('texture', 'bark-copy'),
    });

    assert.deepEqual(copied, [{ kind: 'folder', id: runtimeId('asset-folder', 'look-dev-copy') }]);
    assert.equal(project.assetLibrary.folders['asset-folder:look-dev-copy']!.name, 'Look development copy');
    assert.equal(project.assetLibrary.folders['asset-folder:particles-copy']!.parentId, 'asset-folder:look-dev-copy');
    assert.equal(project.materials.assets['material:diffuse-copy']!.name.endsWith(' copy'), true);
    assert.equal(project.scatter.assets['scatter:meadow-copy']!.name.endsWith(' copy'), true);
    assert.equal(project.models.assets['model:tree-copy']!.name, 'Tree copy');
    assert.equal(project.textures.assets['texture:bark-copy']!.name, 'Bark copy');
    assert.equal(project.assetLibrary.assetFolders['material:diffuse-copy'], 'asset-folder:look-dev-copy');
    assert.equal(project.assetLibrary.assetFolders['model:tree-copy'], 'asset-folder:look-dev-copy');
    assert.equal(project.assetLibrary.assetFolders['texture:bark-copy'], 'asset-folder:look-dev-copy');
    assert.equal(project.assetLibrary.assetFolders['scatter:meadow-copy'], 'asset-folder:particles-copy');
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
