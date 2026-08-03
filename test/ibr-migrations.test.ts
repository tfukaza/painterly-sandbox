import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compileMaterialGraph } from '../src/materials/graph.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { BUILTIN_SCENE_OBJECT_IDS, runtimeId } from '../src/project/ids.js';
import { migrateProjectDocument } from '../src/project/migrations.js';
import { PROJECT_DOCUMENT_VERSION } from '../src/project/types.js';

function outputNode(graph: { nodes: unknown[] }): Record<string, unknown> {
  return graph.nodes.find((value) =>
    typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'surface-output'
  ) as Record<string, unknown>;
}

function legacyV7Project() {
  const project = createDefaultProject({ id: runtimeId('project', 'legacy-ibr') });
  const glossy = structuredClone(project.materials.assets['material:ibr-glossy']!);
  glossy.id = runtimeId('material', 'painterly-specular');
  glossy.name = 'Painterly specular';
  const glossyOutput = outputNode(glossy.graph);
  glossyOutput.surface = 'painterly-reflection';
  glossy.graph.nodes.push(
    {
      id: 'node:uv',
      kind: 'uv-coordinates',
      position: { x: 0, y: 280 },
      channel: 1,
    },
    {
      id: 'node:uv-transform',
      kind: 'uv-transform',
      position: { x: 180, y: 280 },
      scale: [2, 3],
      offset: [0.1, 0.2],
      rotation: 0.3,
    },
    {
      id: 'node:texture',
      kind: 'texture-sample',
      position: { x: 360, y: 280 },
      textureId: null,
      colorSpace: 'srgb',
    },
  );
  glossy.graph.edges.push(
    { id: 'edge:uv', from: { nodeId: 'node:uv', port: 'uv' }, to: { nodeId: 'node:uv-transform', port: 'uv' } },
    { id: 'edge:uv-transform', from: { nodeId: 'node:uv-transform', port: 'uv' }, to: { nodeId: 'node:texture', port: 'uv' } },
  );

  const diffuse = structuredClone(project.materials.assets['material:ibr-diffuse']!);
  diffuse.id = runtimeId('material', 'matte-pbr');
  diffuse.name = 'Matte PBR';
  const diffuseOutput = outputNode(diffuse.graph);
  diffuseOutput.surface = 'pbr';
  diffuseOutput.params = {
    baseColor: '#123456',
    metallic: 0.8,
    roughness: 0.2,
    bevel: 0.6,
  };
  const diffuseColor = diffuse.graph.nodes.find((node) => node.kind === 'color');
  if (diffuseColor?.kind === 'color') diffuseColor.value = '#123456';
  diffuse.graph.nodes.push({
    id: 'node:metallic',
    kind: 'scalar',
    position: { x: 300, y: 380 },
    value: 0.8,
    minimum: 0,
    maximum: 1,
  });
  diffuse.graph.edges.push({
    id: 'edge:metallic',
    from: { nodeId: 'node:metallic', port: 'value' },
    to: { nodeId: diffuseOutput.id as string, port: 'metallic' },
  });

  const custom = structuredClone(glossy);
  custom.id = runtimeId('material', 'moonlit-chrome');
  custom.name = 'Moonlit chrome';
  const coincidentalName = structuredClone(diffuse);
  coincidentalName.id = runtimeId('material', 'custom-matte');

  project.materials.version = 2 as never;
  project.materials.assets = {
    [glossy.id]: glossy,
    [diffuse.id]: diffuse,
    [custom.id]: custom,
    [coincidentalName.id]: coincidentalName,
  };
  project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots = [{
    slot: 0,
    name: 'Surface',
    materialId: glossy.id,
  }];

  const scatterGraph = project.scatter.assets[project.scatter.activeAssetId]!.graph as unknown as Record<string, unknown>;
  scatterGraph.version = 39;
  const globals = scatterGraph.globals as Record<string, unknown>;
  (globals.stages as Record<string, unknown>).detailPbr = true;
  globals.detail = { normalStrength: 1 };
  globals.pbr = { metallic: 0, roughness: 0.7 };
  for (const node of scatterGraph.nodes as Array<Record<string, unknown>>) {
    const params = node.params as Record<string, unknown>;
    if (node.kind === 'output') params.groundShading = 'illustration';
    if (node.kind === 'blade-material') params.shadingMode = 'inherit';
  }
  project.formatVersion = 7 as never;
  return project as unknown;
}

describe('IBR project migrations', () => {
  it('migrates v7 material graphs, IDs, slot references, and scatter v39', () => {
    const result = migrateProjectDocument(legacyV7Project());
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.migratedFrom, 7);
    assert.equal(result.project.formatVersion, 9);
    assert.deepEqual(result.project.assetLibrary, {
      version: 1,
      folders: {},
      assetFolders: {},
    });
    assert.equal(result.project.materials.version, 3);
    assert.equal(result.project.materials.assets['material:painterly-specular'], undefined);
    assert.equal(result.project.materials.assets['material:matte-pbr'], undefined);

    const glossy = result.project.materials.assets['material:ibr-glossy']!;
    assert.equal(glossy.name, 'IBR Glossy');
    assert.equal(compileMaterialGraph(glossy.name, glossy.graph).definition.kind, 'ibr-glossy');
    assert.ok(glossy.graph.nodes.some((node) => node.id === 'node:texture'));
    assert.deepEqual(
      glossy.graph.nodes.find((node) => node.id === 'node:uv-transform'),
      {
        id: 'node:uv-transform',
        kind: 'uv-transform',
        position: { x: 180, y: 280 },
        scale: [2, 3],
        offset: [0.1, 0.2],
        rotation: 0.3,
      },
    );

    const diffuse = result.project.materials.assets['material:ibr-diffuse']!;
    assert.equal(diffuse.name, 'IBR Diffuse');
    const compiledDiffuse = compileMaterialGraph(diffuse.name, diffuse.graph);
    assert.equal(compiledDiffuse.definition.kind, 'ibr-diffuse');
    assert.equal(compiledDiffuse.definition.params.baseColor, '#123456');
    assert.equal(diffuse.graph.edges.some((edge) => edge.to.port === 'metallic'), false);
    assert.equal('metallic' in (outputNode(diffuse.graph).params as object), false);

    const custom = result.project.materials.assets['material:moonlit-chrome']!;
    assert.equal(custom.name, 'Moonlit chrome');
    assert.equal(compileMaterialGraph(custom.name, custom.graph).definition.kind, 'ibr-glossy');
    assert.equal(result.project.materials.assets['material:custom-matte']!.name, 'Matte PBR');
    assert.equal(
      result.project.scene.objects[BUILTIN_SCENE_OBJECT_IDS.editorCube]!.materialSlots[0]!.materialId,
      'material:ibr-glossy',
    );

    const graph = result.project.scatter.assets[result.project.scatter.activeAssetId]!.graph as unknown as Record<string, unknown>;
    assert.equal(graph.version, 40);
    const globals = graph.globals as Record<string, unknown>;
    assert.equal('detail' in globals, false);
    assert.equal('pbr' in globals, false);
    assert.equal('detailPbr' in (globals.stages as object), false);
    for (const node of graph.nodes as Array<Record<string, unknown>>) {
      const params = node.params as Record<string, unknown>;
      assert.equal('groundShading' in params, false);
      assert.equal('shadingMode' in params, false);
    }
  });

  it('keeps the full v0-v9 migration chain live and rejects future data', () => {
    for (let version = 0; version < PROJECT_DOCUMENT_VERSION; version++) {
      const source = createDefaultProject({ id: runtimeId('project', `migration-v${version}`) }) as unknown as Record<string, unknown>;
      source.formatVersion = version;
      if (version === 0) {
        for (const key of ['scene', 'terrain', 'materials', 'scatter', 'environment', 'cameras']) {
          delete (source[key] as Record<string, unknown>).version;
        }
      }
      const result = migrateProjectDocument(source);
      assert.equal(result.ok, true, result.ok ? '' : result.message);
      if (result.ok) assert.equal(result.project.formatVersion, PROJECT_DOCUMENT_VERSION);
    }

    const future = createDefaultProject() as unknown as Record<string, unknown>;
    future.formatVersion = PROJECT_DOCUMENT_VERSION + 1;
    const result = migrateProjectDocument(future);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'unsupported-future-version');
  });
});
