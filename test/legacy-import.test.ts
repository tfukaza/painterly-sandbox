import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import { createIbrMaterialDefinition } from '../src/materials/ibr/presets.js';
import {
  LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
  importLegacyProjectFromStorage,
} from '../src/project/legacy-import.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { LEGACY_ENVIRONMENT_STORAGE_KEY } from '../src/ui/environment/persist.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { LEGACY_GRAPH_STORAGE_KEY } from '../src/ui/graph/persist.js';
import { LEGACY_WORLD_EDITOR_STORAGE_KEY } from '../src/ui/world-editor-state.js';

class MemoryStorage {
  constructor(private readonly values: Record<string, string>) {}
  getItem(key: string): string | null { return this.values[key] ?? null; }
}

function legacyGraph() {
  const graph = structuredClone(createDefaultGraph()) as unknown as Record<string, unknown>;
  graph.version = 39;
  const globals = graph.globals as Record<string, unknown>;
  (globals.stages as Record<string, unknown>).detailPbr = true;
  globals.detail = { normalStrength: 1 };
  globals.pbr = { metallic: 0, roughness: 0.5 };
  return graph;
}

function legacyMaterials() {
  const glossy = createIbrMaterialDefinition('ibr-glossy') as unknown as Record<string, unknown>;
  glossy.kind = 'painterly-reflection';
  glossy.name = 'Custom reflective paint';
  return {
    version: 1,
    assignments: {},
    positions: {},
    materials: {
      'painterly-specular': glossy,
      'matte-pbr': {
        kind: 'pbr',
        name: 'Matte PBR',
        params: { baseColor: '#334455', metallic: 0, roughness: 0.8, bevel: 0.4 },
      },
    },
  };
}

describe('legacy localStorage project import', () => {
  it('imports all four domains and converts material/scatter data to IBR', () => {
    const environment = createDefaultEnvironment();
    environment.lighting.sunAzimuth = 42;
    environment.sound.enabled = true;
    environment.sound.masterVolume = 0.43;
    const world = createDefaultWorldEditorState();
    world.cube.position = [3, 4, 5];
    const storage = new MemoryStorage({
      [LEGACY_GRAPH_STORAGE_KEY]: JSON.stringify(legacyGraph()),
      [LEGACY_ENVIRONMENT_STORAGE_KEY]: JSON.stringify(environment),
      [LEGACY_WORLD_EDITOR_STORAGE_KEY]: JSON.stringify(world),
      [LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY]: JSON.stringify(legacyMaterials()),
    });

    const imported = importLegacyProjectFromStorage(storage);
    assert.deepEqual(imported.defaultedDomains, []);
    assert.deepEqual(Object.keys(imported.sourceKeys).sort(), [
      'environment',
      'graph',
      'showcaseMaterials',
      'worldEditor',
    ]);
    assert.equal(imported.project.scatter.assets[imported.project.scatter.activeAssetId]!.graph.version, 40);
    assert.equal(imported.project.environment.config.lighting.sunAzimuth, 42);
    assert.equal(imported.project.environment.config.sound.enabled, false);
    assert.equal(imported.project.environment.config.sound.masterVolume, 0.43);
    assert.deepEqual(imported.project.scene.objects['object:default-cube']!.transform.position, [3, 4, 5]);
    assert.equal(imported.project.materials.assets['material:ibr-glossy']!.name, 'Custom reflective paint');
    assert.equal(imported.project.materials.assets['material:ibr-diffuse']!.name, 'IBR Diffuse');
    assert.ok(imported.project.materials.assets['material:ibr-specular']);
    assert.ok(imported.project.materials.assets['material:ibr-glass']);
  });

  it('defaults malformed domains without discarding valid ones', () => {
    const storage = new MemoryStorage({
      [LEGACY_GRAPH_STORAGE_KEY]: '{invalid',
      [LEGACY_ENVIRONMENT_STORAGE_KEY]: JSON.stringify(createDefaultEnvironment()),
    });
    const imported = importLegacyProjectFromStorage(storage);
    assert.ok(imported.defaultedDomains.includes('graph'));
    assert.equal(imported.defaultedDomains.includes('environment'), false);
    assert.ok(imported.issues.some((issue) => issue.includes('not valid JSON')));
  });
});
