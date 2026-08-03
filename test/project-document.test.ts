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
  PROJECT_DOCUMENT_VERSION,
  PROJECT_MATERIALS_VERSION,
  PROJECT_SCENE_VERSION,
} from '../src/project/types.js';
import { validateProjectDocument } from '../src/project/validate.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';

const TEST_PROJECT_ID = runtimeId('project', 'ibr-test');

describe('versioned project document', () => {
  it('creates a blank scene with terrain, cube, and disabled scatter', () => {
    const project = createBlankProject({ id: TEST_PROJECT_ID });
    assert.equal(project.name, 'Untitled Scene');
    assert.deepEqual(Object.keys(project.scene.objects), [BUILTIN_SCENE_OBJECT_IDS.editorCube]);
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
    assert.deepEqual(project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]?.transform, {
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

  it('reports invalid references without normalizing them away', () => {
    const invalid = createDefaultProject({ id: TEST_PROJECT_ID });
    invalid.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots.push({
      slot: 0,
      name: 'Invalid test slot',
      materialId: runtimeId('material', 'missing'),
    });
    const validation = validateProjectDocument(invalid);
    assert.equal(validation.ok, false);
    if (!validation.ok)
      assert.ok(validation.issues.some((issue) => issue.includes('references missing material')));
  });
});
