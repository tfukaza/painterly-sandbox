import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addTerrainLayer,
  addWaterBody,
  createDefaultTerrain,
  paintTerrainHole,
  paintTerrainLayer,
  sampleTerrainHeight,
  sculptTerrain,
  terrainByteField,
} from '../src/terrain/heightfield.js';

describe('chunked terrain heightfields', () => {
  it('sculpts, smooths, flattens, and samples persisted height data', () => {
    const terrain = createDefaultTerrain([256, 256]);
    sculptTerrain(terrain, 0, 0, { radius: 12, strength: 2, falloff: 1 }, 'raise');
    assert.ok(sampleTerrainHeight(terrain, 0, 0) > 1.9);
    sculptTerrain(terrain, 0, 0, { radius: 12, strength: 1, falloff: 1 }, 'smooth');
    sculptTerrain(terrain, 0, 0, { radius: 4, strength: 1, falloff: 1 }, 'flatten', 0.5);
    assert.ok(Math.abs(sampleTerrainHeight(terrain, 0, 0) - 0.5) < 0.01);
  });

  it('stores independent splat layers, holes, chunking, LOD, and water', () => {
    const terrain = createDefaultTerrain([256, 256]);
    const layerId = addTerrainLayer(terrain, 'Mud');
    paintTerrainLayer(terrain, layerId, 0, 0, { radius: 10, strength: 1, falloff: 1 });
    const center = Math.floor(terrain.resolution / 2) * terrain.resolution + Math.floor(terrain.resolution / 2);
    assert.equal(terrainByteField(terrain.splatMaps[layerId]!)[center], 255);
    paintTerrainHole(terrain, 0, 0, 5, true);
    assert.equal(terrainByteField(terrain.holeMaskBase64)[center], 255);
    addWaterBody(terrain, 1.25);
    assert.equal(terrain.waterBodies[0]?.height, 1.25);
    assert.equal((terrain.resolution - 1) % terrain.chunkSize, 0);
    assert.ok(terrain.lod.levels >= 2);
  });
});
