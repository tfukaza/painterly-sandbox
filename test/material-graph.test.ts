import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compileMaterialGraph } from '../src/materials/graph.js';
import { encodeProjectBundle, decodeProjectBundle } from '../src/project/bundle.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { BUILTIN_MATERIAL_ASSET_IDS, runtimeId } from '../src/project/ids.js';
import { bytesToBase64, createModelAssetFromBytes } from '../src/project/model-assets.js';
import { validateProjectDocument } from '../src/project/validate.js';

function glbWithMaterials(names: string[]): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify({
    asset: { version: '2.0' },
    materials: names.map((name) => ({ name })),
  }));
  const paddedLength = Math.ceil(json.byteLength / 4) * 4;
  const bytes = new Uint8Array(20 + paddedLength);
  bytes.set([0x67, 0x6c, 0x54, 0x46]);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.byteLength, true);
  view.setUint32(12, paddedLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.fill(0x20, 20);
  bytes.set(json, 20);
  return bytes;
}

describe('material graph assets', () => {
  it('compiles connected color, scalar, texture, and transformed UV inputs', () => {
    const project = createDefaultProject();
    const material = project.materials.assets[BUILTIN_MATERIAL_ASSET_IDS.mattePbr]!;
    const textureId = runtimeId('texture', 'checker');
    material.graph.nodes.push(
      { id: 'node:texture', kind: 'texture-sample', position: { x: 200, y: 80 }, textureId, colorSpace: 'srgb' },
      { id: 'node:uv', kind: 'uv-coordinates', position: { x: 0, y: 260 }, channel: 1 },
      { id: 'node:uv-transform', kind: 'uv-transform', position: { x: 220, y: 260 }, scale: [2, 3], offset: [0.1, -0.2], rotation: 0.5 },
      { id: 'node:roughness', kind: 'scalar', position: { x: 220, y: 420 }, value: 0.18, minimum: 0, maximum: 1 },
    );
    material.graph.edges = material.graph.edges.filter((edge) => edge.to.port !== 'baseColor');
    material.graph.edges.push(
      { id: 'edge:texture', from: { nodeId: 'node:texture', port: 'color' }, to: { nodeId: 'node:output', port: 'baseColor' } },
      { id: 'edge:uv', from: { nodeId: 'node:uv', port: 'uv' }, to: { nodeId: 'node:uv-transform', port: 'uv' } },
      { id: 'edge:transform', from: { nodeId: 'node:uv-transform', port: 'uv' }, to: { nodeId: 'node:texture', port: 'uv' } },
      { id: 'edge:roughness', from: { nodeId: 'node:roughness', port: 'value' }, to: { nodeId: 'node:output', port: 'roughness' } },
    );
    const compiled = compileMaterialGraph(material.name, material.graph);
    assert.equal(compiled.baseColorTextureId, textureId);
    assert.deepEqual(compiled.uv, { channel: 1, scale: [2, 3], offset: [0.1, -0.2], rotation: 0.5 });
    assert.equal(compiled.definition.kind, 'pbr');
    if (compiled.definition.kind === 'pbr') assert.equal(compiled.definition.params.roughness, 0.18);
  });

  it('extracts stable named material slots from imported GLBs', () => {
    const asset = createModelAssetFromBytes('two-materials.glb', glbWithMaterials(['Brick', 'Mortar']));
    assert.deepEqual(asset.materialSlots, [
      { slot: 0, name: 'Brick' },
      { slot: 1, name: 'Mortar' },
    ]);
  });

  it('round-trips texture payloads outside the project manifest', () => {
    const project = createDefaultProject();
    const id = runtimeId('texture', 'tiny-png');
    const bytes = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);
    project.textures.assets[id] = {
      id,
      name: 'Tiny PNG',
      fileName: 'tiny.png',
      mimeType: 'image/png',
      byteLength: bytes.byteLength,
      width: 1,
      height: 1,
      contentBase64: bytesToBase64(bytes),
    };
    const decoded = decodeProjectBundle(encodeProjectBundle(project)).project;
    assert.deepEqual(decoded.textures.assets[id], project.textures.assets[id]);
    assert.equal(validateProjectDocument(decoded).ok, true);
  });
});
