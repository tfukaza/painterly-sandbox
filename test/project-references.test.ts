import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultProject } from '../src/project/default-project.js';
import { BUILTIN_SCENE_OBJECT_IDS, runtimeId } from '../src/project/ids.js';
import { buildProjectAssetReferenceIndex } from '../src/project/references.js';

describe('project asset references', () => {
  it('indexes scene, material texture, terrain texture, and active scatter usage', () => {
    const project = createDefaultProject();
    const materialId = runtimeId('material', 'paint');
    const modelId = runtimeId('model', 'tree');
    const textureId = runtimeId('texture', 'bark');
    const cube = project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]!;
    cube.source = { kind: 'model', assetId: modelId };
    cube.materialSlots = [{ slot: 0, name: 'Bark', materialId }];
    project.materials.assets[materialId] = structuredClone(Object.values(project.materials.assets)[0]!);
    project.materials.assets[materialId]!.id = materialId;
    project.materials.assets[materialId]!.graph.nodes.push({
      id: 'node:texture', kind: 'texture-sample', position: { x: 0, y: 0 },
      textureId, colorSpace: 'srgb',
    });
    project.terrain.surfaceLayers[0]!.textureId = textureId;

    const index = buildProjectAssetReferenceIndex(project);
    assert.deepEqual(index.models[modelId], ['Cube']);
    assert.deepEqual(index.materials[materialId], ['Cube · Bark']);
    assert.equal(index.textures[textureId]?.length, 2);
    assert.deepEqual(index.scatter[project.scatter.activeAssetId], ['Scene scatter']);
  });
});
