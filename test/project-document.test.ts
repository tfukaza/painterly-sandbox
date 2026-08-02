import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createDefaultShowcaseMaterialState,
} from '../src/generator/showcase-material.js';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import {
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
  type ProjectDocument,
} from '../src/project/types.js';
import { validateProjectDocument } from '../src/project/validate.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';

const TEST_PROJECT_ID = runtimeId('project', 'phase-1a-test');

describe('project document foundation', () => {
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
    assert.ok(project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.specularTrain]);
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
    assert.equal(
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.rustingRelic]?.visible,
      true,
    );
    assert.deepEqual(
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.interactionSphere]
        ?.transform.scale,
      [2.75, 2.75, 2.75],
    );
    const sphere =
      project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.specularSphere];
    assert.equal(sphere?.visible, true);
    assert.deepEqual(sphere?.transform.position, [11, 12, 13]);
    assert.equal(
      sphere?.materialSlots[0]?.materialId,
      BUILTIN_MATERIAL_ASSET_IDS.mattePbr,
    );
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
    invalid.scene.objects[
      BUILTIN_SCENE_OBJECT_IDS.specularSphere
    ]!.materialSlots[0]!.materialId = runtimeId('material', 'missing');
    const validation = validateProjectDocument(invalid);
    assert.equal(validation.ok, false);
    if (!validation.ok)
      assert.ok(
        validation.issues.some((issue) =>
          issue.includes('references missing material'),
        ),
      );
  });

  it('keeps deterministic built-in IDs across independent imports', () => {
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
