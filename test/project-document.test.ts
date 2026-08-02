import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createDefaultShowcaseMaterialState,
} from '../src/generator/showcase-material.js';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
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
import { importLegacyProjectState } from '../src/project/legacy-import.js';
import { migrateProjectDocument } from '../src/project/migrations.js';
import {
  PROJECT_DOCUMENT_VERSION,
  PROJECT_SCENE_VERSION,
} from '../src/project/types.js';
import { validateProjectDocument } from '../src/project/validate.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';

const TEST_PROJECT_ID = runtimeId('project', 'phase-1a-test');

describe('project document foundation', () => {
  it('creates a genuinely blank scene copy with terrain, cube, and disabled scatter', () => {
    const project = createBlankProject({ id: TEST_PROJECT_ID });
    assert.equal(project.name, 'Untitled Scene');
    assert.deepEqual(Object.keys(project.scene.objects), [BUILTIN_SCENE_OBJECT_IDS.editorCube]);
    const scatter = project.scatter.assets[project.scatter.activeAssetId]!;
    assert.equal(scatter.name, 'Empty Scatter');
    assert.equal(scatter.graph.nodes.filter((node) => 'enabled' in node && node.enabled).length, 0);
    assert.equal(Object.values(scatter.graph.globals.stages).some(Boolean), false);
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('creates a target-shaped project that validates and round-trips through JSON', () => {
    const project = createDefaultProject({
      id: TEST_PROJECT_ID,
      name: 'Phase 1A Test',
    });

    assert.equal(project.formatVersion, PROJECT_DOCUMENT_VERSION);
    assert.equal(project.id, TEST_PROJECT_ID);
    assert.equal(project.name, 'Phase 1A Test');
    assert.equal(project.scene.version, PROJECT_SCENE_VERSION);
    assert.equal(project.terrain.version, 2);
    assert.equal(project.models.version, 2);
    assert.equal(project.materials.version, 2);
    assert.equal(project.textures.version, 1);
    assert.equal(project.scatter.version, 1);
    assert.equal(project.environment.version, 1);
    assert.equal(project.cameras.version, 2);
    assert.equal(
      project.scatter.assets[DEFAULT_SCATTER_ASSET_ID]?.graph.version,
      createDefaultGraph().version,
    );
    assert.ok(project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]);
    assert.deepEqual(Object.keys(project.scene.objects), [
      BUILTIN_SCENE_OBJECT_IDS.editorCube,
    ]);
    assert.deepEqual(project.scene.rootObjectIds, [
      BUILTIN_SCENE_OBJECT_IDS.editorCube,
    ]);
    assert.deepEqual(project.models.assets, {});
    assert.ok(
      project.materials.assets[
        BUILTIN_MATERIAL_ASSET_IDS.painterlySpecular
      ],
    );

    const validation = validateProjectDocument(project);
    assert.equal(validation.ok, true);
    const parsed = JSON.parse(JSON.stringify(project)) as unknown;
    const migrated = migrateProjectDocument(parsed);
    assert.equal(migrated.ok, true);
    if (migrated.ok) {
      assert.equal(migrated.migratedFrom, null);
      assert.deepEqual(migrated.project, project);
      assert.notEqual(migrated.project, project);
    }
  });

  it('maps all current state domains into addressable project sections', () => {
    const graph = createDefaultGraph();
    graph.nextId += 17;
    const environment = createDefaultEnvironment();
    environment.lighting.sunAzimuth = 123;
    environment.interaction.sphereRadius = 2.75;
    const worldEditor = createDefaultWorldEditorState();
    worldEditor.cube.visible = true;
    worldEditor.cube.position = [7, 8, 9];
    worldEditor.cube.size = [3, 4, 5];
    worldEditor.cube.tool = 'scale';
    worldEditor.rustedCarVisible = true;
    worldEditor.showcaseObjectsVisible = true;
    const showcaseMaterials = createDefaultShowcaseMaterialState();
    showcaseMaterials.assignments['specular-sphere'] = 'matte-pbr';
    showcaseMaterials.positions['specular-sphere'] = [11, 12, 13];
    showcaseMaterials.materials['matte-pbr'].name = 'Soft clay';

    const project = createProjectFromCurrentState(
      { graph, environment, worldEditor, showcaseMaterials },
      { id: TEST_PROJECT_ID, name: 'Imported project' },
    );

    assert.equal(
      project.scatter.assets[DEFAULT_SCATTER_ASSET_ID]?.graph.nextId,
      graph.nextId,
    );
    assert.equal(project.environment.config.lighting.sunAzimuth, 123);
    assert.deepEqual(
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]?.transform,
      {
        position: [7, 8, 9],
        rotation: [0, 0, 0],
        scale: [3, 4, 5],
      },
    );
    assert.equal(project.scene.transformTool, 'scale');
    assert.equal(project.environment.config.interaction.sphereRadius, 2.75);
    assert.deepEqual(Object.keys(project.scene.objects), [
      BUILTIN_SCENE_OBJECT_IDS.editorCube,
    ]);
    assert.deepEqual(project.models.assets, {});
    assert.equal(
      project.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr]
        ?.name,
      'Soft clay',
    );
    assert.equal(validateProjectDocument(project).ok, true);
  });

  it('imports valid legacy state and defaults invalid domains independently', () => {
    const graph = createDefaultGraph();
    graph.nextId += 3;
    const result = importLegacyProjectState(
      {
        graph,
        environment: { version: -1 },
        worldEditor: createDefaultWorldEditorState(),
        showcaseMaterials: createDefaultShowcaseMaterialState(),
      },
      { id: TEST_PROJECT_ID },
    );

    assert.deepEqual(result.defaultedDomains, ['environment']);
    assert.equal(result.issues.length, 1);
    assert.equal(
      result.project.scatter.assets[DEFAULT_SCATTER_ASSET_ID]?.graph.nextId,
      graph.nextId,
    );
    assert.deepEqual(
      result.project.environment.config,
      createDefaultEnvironment(),
    );
    assert.equal(validateProjectDocument(result.project).ok, true);

    const empty = importLegacyProjectState({}, { id: TEST_PROJECT_ID });
    assert.deepEqual(empty.defaultedDomains, [
      'graph',
      'environment',
      'worldEditor',
      'showcaseMaterials',
    ]);
    assert.equal(validateProjectDocument(empty.project).ok, true);
  });

  it('migrates the unversioned-section v0 draft sequentially to the current document', () => {
    const current = createDefaultProject({ id: TEST_PROJECT_ID });
    const draft = structuredClone(current) as unknown as Record<string, unknown>;
    draft.formatVersion = 0;
    for (const key of [
      'scene',
      'terrain',
      'models',
      'materials',
      'scatter',
      'environment',
      'cameras',
    ]) {
      const section = draft[key] as Record<string, unknown>;
      delete section.version;
    }

    const result = migrateProjectDocument(draft);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.migratedFrom, 0);
      assert.deepEqual(result.project, current);
    }
  });

  it('migrates v1 scenes with deterministic sibling order', () => {
    const current = createDefaultProject({ id: TEST_PROJECT_ID });
    const legacy = structuredClone(current) as unknown as Record<string, unknown>;
    legacy.formatVersion = 1;
    const scene = legacy.scene as Record<string, unknown>;
    scene.version = 1;
    const objects = scene.objects as Record<string, Record<string, unknown>>;
    for (const object of Object.values(objects)) delete object.order;

    const result = migrateProjectDocument(legacy);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.migratedFrom, 1);
      assert.deepEqual(result.project, current);
    }
  });

  it('migrates v2 projects with an empty model library', () => {
    const current = createDefaultProject({ id: TEST_PROJECT_ID });
    const legacy = structuredClone(current) as unknown as Record<string, unknown>;
    legacy.formatVersion = 2;
    delete legacy.models;
    (legacy.scene as Record<string, unknown>).version = 2;

    const result = migrateProjectDocument(legacy);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.migratedFrom, 2);
      assert.deepEqual(result.project, current);
    }
  });

  it('retires legacy built-ins in v6 while preserving and reparenting authored descendants', () => {
    const current = createDefaultProject({ id: TEST_PROJECT_ID });
    const legacy = structuredClone(current) as unknown as Record<string, unknown>;
    legacy.formatVersion = 6;
    const scene = legacy.scene as Record<string, unknown>;
    const objects = scene.objects as Record<string, Record<string, unknown>>;
    const roots = scene.rootObjectIds as string[];
    const models = legacy.models as Record<string, unknown>;
    const modelAssets = models.assets as Record<string, unknown>;
    const retiredId = runtimeId('object', 'legacy-train');
    const groupId = runtimeId('object', 'authored-group');
    const importedId = runtimeId('object', 'imported-arch');
    const modelId = runtimeId('model', 'arch');
    const transform = {
      position: [4, 0, 2],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    };

    modelAssets[modelId] = {
      id: modelId,
      name: 'Arch',
      fileName: 'arch.glb',
      format: 'glb',
      byteLength: 12,
      contentBase64: 'Z2xURgIAAAAMAAAA',
      materialSlots: [],
    };
    objects[retiredId] = {
      id: retiredId,
      name: 'Legacy train',
      parentId: null,
      order: 1,
      visible: true,
      source: { kind: 'builtin', builtin: 'specular-train' },
      transform,
      materialSlots: [],
    };
    objects[groupId] = {
      id: groupId,
      name: 'Authored group',
      parentId: retiredId,
      order: 0,
      visible: true,
      source: { kind: 'group' },
      transform,
      materialSlots: [],
    };
    objects[importedId] = {
      id: importedId,
      name: 'Imported arch',
      parentId: groupId,
      order: 0,
      visible: true,
      source: { kind: 'model', assetId: modelId },
      transform,
      materialSlots: [],
    };
    roots.push(retiredId);

    const result = migrateProjectDocument(legacy);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.migratedFrom, 6);
      assert.equal(result.project.scene.objects[retiredId], undefined);
      assert.equal(result.project.scene.objects[groupId]?.parentId, null);
      assert.equal(result.project.scene.objects[importedId]?.parentId, groupId);
      assert.deepEqual(result.project.scene.rootObjectIds, [
        BUILTIN_SCENE_OBJECT_IDS.editorCube,
        groupId,
      ]);
      assert.ok(result.project.models.assets[modelId]);
      assert.equal(validateProjectDocument(result.project).ok, true);
    }
  });

  it('reports future versions and invalid references without normalizing them away', () => {
    const future = createDefaultProject({ id: TEST_PROJECT_ID }) as unknown as Record<
      string,
      unknown
    >;
    future.formatVersion = PROJECT_DOCUMENT_VERSION + 1;
    const migration = migrateProjectDocument(future);
    assert.equal(migration.ok, false);
    if (!migration.ok)
      assert.equal(migration.code, 'unsupported-future-version');

    const invalid = createDefaultProject({ id: TEST_PROJECT_ID });
    invalid.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots.push({
      slot: 0,
      name: 'Invalid test slot',
      materialId: runtimeId('material', 'missing'),
    });
    const validation = validateProjectDocument(invalid);
    assert.equal(validation.ok, false);
    if (!validation.ok)
      assert.ok(
        validation.issues.some((issue) =>
          issue.includes('references missing material'),
        ),
      );
  });

  it('keeps the minimal default IDs deterministic across independent imports', () => {
    const sources = {
      graph: createDefaultGraph(),
      environment: createDefaultEnvironment(),
      worldEditor: createDefaultWorldEditorState(),
      showcaseMaterials: createDefaultShowcaseMaterialState(),
    };
    const first = importLegacyProjectState(sources, {
      id: runtimeId('project', 'first'),
    }).project;
    const second = importLegacyProjectState(sources, {
      id: runtimeId('project', 'second'),
    }).project;

    assert.deepEqual(
      Object.keys(first.scene.objects),
      Object.keys(second.scene.objects),
    );
    assert.deepEqual(Object.keys(first.scene.objects), [
      BUILTIN_SCENE_OBJECT_IDS.editorCube,
    ]);
    assert.deepEqual(
      Object.keys(first.materials.assets),
      Object.keys(second.materials.assets),
    );
    assert.deepEqual(
      Object.keys(first.scatter.assets),
      Object.keys(second.scatter.assets),
    );
  });
});
