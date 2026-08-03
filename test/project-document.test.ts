import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import { compileMaterialGraph } from '../src/materials/graph.js';
import { IBR_SURFACE_KINDS } from '../src/materials/ibr/types.js';
import {
  createBlankProject,
  createDefaultProject,
  createProjectFromCurrentState,
} from '../src/project/default-project.js';
import {
  BUILTIN_MATERIAL_ASSET_IDS,
  BUILTIN_SCENE_OBJECT_IDS,
  DEFAULT_SCATTER_ASSET_ID,
  runtimeId,
} from '../src/project/ids.js';
import { migrateProjectDocument } from '../src/project/migrations.js';
import {
  DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS,
  PROJECT_DOCUMENT_VERSION,
  PROJECT_MATERIALS_VERSION,
  PROJECT_SCENE_VERSION,
  PROJECT_TERRAIN_VERSION,
} from '../src/project/types.js';
import { validateProjectDocument } from '../src/project/validate.js';
import {
  DEFAULT_MEADOW_SURFACE_COLOR,
  sculptTerrain,
  terrainHeights,
} from '../src/terrain/heightfield.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';

const TEST_PROJECT_ID = runtimeId('project', 'ibr-test');

describe('versioned project document', () => {
  it('migrates oversized small vegetation to the one-unit scene scale', () => {
    const source = createDefaultProject({ id: TEST_PROJECT_ID }) as unknown as Record<string, any>;
    source.formatVersion = 13;
    const graph = source.scatter.assets[source.scatter.activeAssetId].graph;
    const blade = graph.nodes.find((node: Record<string, any>) => node.kind === 'blade-model');
    blade.params.height = 2;
    blade.params.width = 0.2;
    blade.params.topWidth = 0.02;
    graph.globals.cover.height = 3;
    graph.globals.cover.width = 6;
    graph.globals.cover.groundOffset = -0.09;

    const result = migrateProjectDocument(source);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const migratedGraph = result.project.scatter.assets[result.project.scatter.activeAssetId]!.graph;
    const migratedBlade = migratedGraph.nodes.find((node) => node.kind === 'blade-model');
    assert.equal(migratedBlade?.kind, 'blade-model');
    if (migratedBlade?.kind === 'blade-model') {
      assert.equal(migratedBlade.params.height, 0.125);
      assert.equal(migratedBlade.params.width, 0.0125);
      assert.equal(migratedBlade.params.topWidth, 0.00125);
    }
    assert.equal(migratedGraph.globals.cover.height, 0.1);
    assert.equal(migratedGraph.globals.cover.width, 0.2);
    assert.ok(Math.abs(migratedGraph.globals.cover.groundOffset + 0.003) < 1e-9);
  });

  it('migrates the previous default meadow color without overwriting custom paint colors', () => {
    const legacyDefault = createDefaultProject({ id: TEST_PROJECT_ID }) as unknown as Record<string, any>;
    legacyDefault.formatVersion = 12;
    legacyDefault.terrain.surfaceLayers[0].color = '#668B45';
    const migratedDefault = migrateProjectDocument(legacyDefault);
    assert.equal(migratedDefault.ok, true);
    if (migratedDefault.ok) {
      assert.equal(
        migratedDefault.project.terrain.surfaceLayers[0]?.color,
        DEFAULT_MEADOW_SURFACE_COLOR,
      );
    }

    const custom = createDefaultProject({ id: TEST_PROJECT_ID }) as unknown as Record<string, any>;
    custom.formatVersion = 12;
    custom.terrain.surfaceLayers[0].color = '#123456';
    const migratedCustom = migrateProjectDocument(custom);
    assert.equal(migratedCustom.ok, true);
    if (migratedCustom.ok)
      assert.equal(migratedCustom.project.terrain.surfaceLayers[0]?.color, '#123456');
  });

  it('migrates the terrain into the scene and converts UV repeats to meter-sized paint tiles', () => {
    const source = createDefaultProject() as unknown as Record<string, any>;
    source.formatVersion = 11;
    source.scene.version = 5;
    delete source.scene.objects[BUILTIN_SCENE_OBJECT_IDS.terrain];
    source.scene.rootObjectIds = source.scene.rootObjectIds.filter((id: string) => id !== BUILTIN_SCENE_OBJECT_IDS.terrain);
    source.terrain.version = 2;
    for (const layer of source.terrain.surfaceLayers) {
      layer.uvScale = source.terrain.size[0] / layer.tileSize;
      delete layer.tileSize;
      delete layer.purpose;
    }
    const result = migrateProjectDocument(source);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.project.terrain.version, PROJECT_TERRAIN_VERSION);
    assert.deepEqual(result.project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.terrain]?.source, { kind: 'terrain' });
    assert.equal(result.project.terrain.surfaceLayers[0]?.purpose, 'surface');
    assert.ok((result.project.terrain.surfaceLayers[0]?.tileSize ?? 0) > 0);
  });

  it('creates a blank scene with terrain, cube, and disabled scatter', () => {
    const project = createBlankProject({ id: TEST_PROJECT_ID });
    assert.equal(project.name, 'Untitled Scene');
    assert.deepEqual(Object.keys(project.scene.objects), [
      BUILTIN_SCENE_OBJECT_IDS.terrain,
      BUILTIN_SCENE_OBJECT_IDS.defaultCube,
      BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe,
    ]);
    assert.deepEqual(project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]?.source, {
      kind: 'builtin',
      builtin: 'cube',
    });
    assert.equal(
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]?.materialSlots[0]?.materialId,
      BUILTIN_MATERIAL_ASSET_IDS.ibrDiffuse,
    );
    assert.deepEqual(
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]?.source,
      {
        kind: 'reflection-probe',
        shape: 'sphere',
        radius: DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS,
        resolution: 256,
        priority: 0,
      },
    );
    assert.deepEqual(
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]?.materialSlots,
      [],
    );
    const scatter = project.scatter.assets[project.scatter.activeAssetId]!;
    assert.equal(scatter.name, 'Empty Particles');
    assert.equal(scatter.graph.nodes.filter((node) => 'enabled' in node && node.enabled).length, 0);
    assert.equal(Object.values(scatter.graph.globals.stages).some(Boolean), false);
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('seeds exactly the four built-in IBR object materials', () => {
    const project = createDefaultProject({ id: TEST_PROJECT_ID, name: 'IBR Test' });
    assert.equal(project.formatVersion, PROJECT_DOCUMENT_VERSION);
    assert.equal(project.scene.version, PROJECT_SCENE_VERSION);
    assert.equal(project.materials.version, PROJECT_MATERIALS_VERSION);
    assert.deepEqual(
      Object.keys(project.materials.assets).sort(),
      Object.values(BUILTIN_MATERIAL_ASSET_IDS).sort(),
    );
    const kinds = Object.values(project.materials.assets)
      .map((asset) => compileMaterialGraph(asset.name, asset.graph).definition.kind)
      .sort();
    assert.deepEqual(kinds, [...IBR_SURFACE_KINDS].sort());
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('maps current graph, environment, and editor state into project sections', () => {
    const graph = createDefaultGraph();
    graph.nextId += 17;
    const environment = createDefaultEnvironment();
    environment.lighting.sunAzimuth = 123;
    const worldEditor = createDefaultWorldEditorState();
    worldEditor.cube.visible = true;
    worldEditor.cube.position = [7, 8, 9];
    worldEditor.cube.size = [3, 4, 5];
    worldEditor.cube.tool = 'scale';

    const project = createProjectFromCurrentState(
      { graph, environment, worldEditor },
      { id: TEST_PROJECT_ID, name: 'Current state' },
    );
    assert.equal(project.scatter.assets[DEFAULT_SCATTER_ASSET_ID]?.graph.nextId, graph.nextId);
    assert.equal(project.environment.config.lighting.sunAzimuth, 123);
    assert.deepEqual(project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]?.transform, {
      position: [7, 8, 9],
      rotation: [0, 0, 0],
      scale: [3, 4, 5],
    });
    assert.equal(project.scene.transformTool, 'scale');
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('loads current documents, migrates older documents, and blocks future documents', () => {
    const current = createDefaultProject({ id: TEST_PROJECT_ID });
    const loaded = migrateProjectDocument(JSON.parse(JSON.stringify(current)));
    assert.equal(loaded.ok, true);
    if (loaded.ok) {
      assert.deepEqual(loaded.project, current);
      assert.notEqual(loaded.project, current);
    }

    const older = structuredClone(current) as unknown as Record<string, unknown>;
    older.formatVersion = PROJECT_DOCUMENT_VERSION - 1;
    const migrated = migrateProjectDocument(older);
    assert.equal(migrated.ok, true);
    if (migrated.ok) assert.equal(migrated.migratedFrom, PROJECT_DOCUMENT_VERSION - 1);

    const future = structuredClone(current) as unknown as Record<string, unknown>;
    future.formatVersion = PROJECT_DOCUMENT_VERSION + 1;
    const rejected = migrateProjectDocument(future);
    assert.equal(rejected.ok, false);
    if (!rejected.ok) assert.equal(rejected.code, 'unsupported-future-version');
  });

  it('shrinks only the legacy terrain-sized default reflection probe', () => {
    const legacy = createDefaultProject({ id: TEST_PROJECT_ID });
    legacy.formatVersion = 15 as never;
    const legacyProbe = legacy.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]!;
    assert.equal(legacyProbe.source.kind, 'reflection-probe');
    if (legacyProbe.source.kind !== 'reflection-probe' || legacyProbe.source.shape !== 'sphere') return;
    legacyProbe.source.radius = Math.hypot(legacy.terrain.size[0] * 0.5, legacy.terrain.size[1] * 0.5) * 1.1;

    const migrated = migrateProjectDocument(legacy);
    assert.equal(migrated.ok, true);
    if (!migrated.ok) return;
    const migratedProbe = migrated.project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]!;
    assert.equal(migratedProbe.source.kind, 'reflection-probe');
    if (migratedProbe.source.kind === 'reflection-probe' && migratedProbe.source.shape === 'sphere') {
      assert.equal(migratedProbe.source.radius, DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS);
    }

    const custom = createDefaultProject({ id: TEST_PROJECT_ID });
    custom.formatVersion = 15 as never;
    const customProbe = custom.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]!;
    assert.equal(customProbe.source.kind, 'reflection-probe');
    if (customProbe.source.kind !== 'reflection-probe' || customProbe.source.shape !== 'sphere') return;
    customProbe.source.radius = 42;
    const preserved = migrateProjectDocument(custom);
    assert.equal(preserved.ok, true);
    if (!preserved.ok) return;
    const preservedProbe = preserved.project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]!;
    assert.equal(preservedProbe.source.kind, 'reflection-probe');
    if (preservedProbe.source.kind === 'reflection-probe' && preservedProbe.source.shape === 'sphere') {
      assert.equal(preservedProbe.source.radius, 42);
    }
  });

  it('mutes migrated projects without clearing their authored sound mix', () => {
    const legacy = createDefaultProject({ id: TEST_PROJECT_ID });
    legacy.formatVersion = 16 as never;
    legacy.environment.config.sound.enabled = true;
    legacy.environment.config.sound.masterVolume = 0.37;
    legacy.environment.config.sound.categories.wildlife.volume = 0.19;

    const migrated = migrateProjectDocument(legacy);
    assert.equal(migrated.ok, true);
    if (!migrated.ok) return;
    assert.equal(migrated.project.environment.config.sound.enabled, false);
    assert.equal(migrated.project.environment.config.sound.masterVolume, 0.37);
    assert.equal(migrated.project.environment.config.sound.categories.wildlife.volume, 0.19);
  });

  it('migrates v10 objects to automatic reflection selection and adds a local probe', () => {
    const current = createDefaultProject({ id: TEST_PROJECT_ID });
    sculptTerrain(
      current.terrain,
      0,
      0,
      { radius: 4, strength: 12, falloff: 1 },
      'raise',
    );
    const heights = terrainHeights(current.terrain);
    let minimumHeight = heights[0]!;
    let maximumHeight = heights[0]!;
    for (const height of heights) {
      minimumHeight = Math.min(minimumHeight, height);
      maximumHeight = Math.max(maximumHeight, height);
    }
    const legacy = structuredClone(current) as unknown as Record<string, unknown>;
    legacy.formatVersion = 10;
    const scene = legacy.scene as Record<string, unknown>;
    scene.version = 4;
    const objects = scene.objects as Record<string, Record<string, unknown>>;
    delete objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe];
    delete objects[BUILTIN_SCENE_OBJECT_IDS.terrain];
    scene.rootObjectIds = [BUILTIN_SCENE_OBJECT_IDS.defaultCube];
    for (const object of Object.values(objects)) delete object.reflectionSourceId;
    (legacy.terrain as Record<string, unknown>).size = [100, 200];

    const migrated = migrateProjectDocument(legacy);
    assert.equal(migrated.ok, true);
    if (!migrated.ok) return;
    assert.equal(migrated.project.scene.version, PROJECT_SCENE_VERSION);
    assert.equal(
      migrated.project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]!.reflectionSourceId,
      null,
    );
    const probe = migrated.project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultReflectionProbe]!;
    assert.deepEqual(probe.source, {
      kind: 'reflection-probe',
      shape: 'sphere',
      radius: DEFAULT_SPHERE_REFLECTION_PROBE_RADIUS,
      resolution: 256,
      priority: 0,
    });
    assert.deepEqual(probe.transform.position, [
      0,
      (minimumHeight + maximumHeight) * 0.5,
      0,
    ]);
    assert.deepEqual(probe.materialSlots, []);
  });

  it('reports invalid references without normalizing them away', () => {
    const invalid = createDefaultProject({ id: TEST_PROJECT_ID });
    invalid.scene.objects[BUILTIN_SCENE_OBJECT_IDS.defaultCube]!.materialSlots[0]!.materialId =
      runtimeId('material', 'missing');
    const validation = validateProjectDocument(invalid);
    assert.equal(validation.ok, false);
    if (!validation.ok)
      assert.ok(validation.issues.some((issue) => issue.includes('references missing material')));
  });
});
