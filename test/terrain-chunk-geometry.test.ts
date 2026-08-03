import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTerrainChunkGeometry } from '../src/terrain/chunk-geometry.js';

describe('terrain chunk geometry', () => {
  it('builds upward-facing indexed geometry and respects holes', () => {
    const heights = new Float32Array(25);
    const holes = new Uint8Array(25);
    holes[0] = 255;
    const [chunk] = buildTerrainChunkGeometry({
      resolution: 5,
      size: [4, 4],
      chunkSize: 4,
      heights,
      holes,
      chunks: [{ chunkX: 0, chunkZ: 0, level: 0 }],
    });
    assert.ok(chunk);
    assert.equal(chunk.positions.length, 75);
    assert.equal(chunk.indices.length, 15 * 6);
    for (let index = 1; index < chunk.normals.length; index += 3)
      assert.ok(chunk.normals[index]! > 0.99);
  });

  it('keeps renderer-facing winding and normals upward on a slope', () => {
    const heights = new Float32Array([
      0, 1, 2,
      0, 1, 2,
      0, 1, 2,
    ]);
    const [chunk] = buildTerrainChunkGeometry({
      resolution: 3,
      size: [2, 2],
      chunkSize: 2,
      heights,
      holes: new Uint8Array(9),
      chunks: [{ chunkX: 0, chunkZ: 0, level: 0 }],
    });
    assert.ok(chunk);
    assert.deepEqual([...chunk.indices.slice(0, 6)], [0, 1, 3, 1, 4, 3]);
    for (let index = 0; index < chunk.normals.length; index += 3) {
      assert.ok(chunk.normals[index]! < -0.7, 'normal tilts against the rising X slope');
      assert.ok(chunk.normals[index + 1]! > 0.7, 'normal points above the terrain');
      assert.ok(Math.abs(chunk.normals[index + 2]!) < 1e-6);
    }
  });

  it('builds requested LODs in one task', () => {
    const chunks = buildTerrainChunkGeometry({
      resolution: 5,
      size: [4, 4],
      chunkSize: 4,
      heights: new Float32Array(25),
      holes: new Uint8Array(25),
      chunks: [
        { chunkX: 0, chunkZ: 0, level: 0 },
        { chunkX: 0, chunkZ: 0, level: 1 },
      ],
    });
    assert.deepEqual(chunks.map((chunk) => chunk.step), [1, 2]);
    assert.equal(chunks[1]!.positions.length, 27);
  });
});
