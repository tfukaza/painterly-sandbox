import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addTerrainLayer,
  addWaterBody,
  createTerrainHeightfieldSnapshot,
  createDefaultTerrain,
  DEFAULT_MEADOW_SURFACE_COLOR,
  paintTerrainHole,
  paintTerrainLayer,
  paintTerrainLayerBox,
  sampleTerrainPaintMask,
  sampleTerrainHeight,
  sampleTerrainHeightfield,
  sculptTerrain,
  terrainByteField,
  terrainPaintMask,
} from '../src/terrain/heightfield.js';

describe('chunked terrain heightfields', () => {
  it('uses the bright meadow green as the canonical ground surface', () => {
    const terrain = createDefaultTerrain([256, 256]);
    assert.equal(terrain.surfaceLayers[0]?.name, 'Meadow');
    assert.equal(terrain.surfaceLayers[0]?.color, DEFAULT_MEADOW_SURFACE_COLOR);
    assert.equal(DEFAULT_MEADOW_SURFACE_COLOR, '#75bd2e');
  });

  it('sculpts, smooths, flattens, and samples persisted height data', () => {
    const terrain = createDefaultTerrain([256, 256]);
    sculptTerrain(terrain, 0, 0, { radius: 12, strength: 2, falloff: 1 }, 'raise');
    assert.ok(sampleTerrainHeight(terrain, 0, 0) > 1.9);
    sculptTerrain(terrain, 0, 0, { radius: 12, strength: 1, falloff: 1 }, 'smooth');
    sculptTerrain(terrain, 0, 0, { radius: 4, strength: 1, falloff: 1 }, 'flatten', 0.5);
    assert.ok(Math.abs(sampleTerrainHeight(terrain, 0, 0) - 0.5) < 0.01);
  });

  it('samples a decoded runtime snapshot independently of later persistence changes', () => {
    const terrain = createDefaultTerrain([64, 64]);
    sculptTerrain(terrain, 0, 0, { radius: 8, strength: 2, falloff: 1 }, 'raise');
    const snapshot = createTerrainHeightfieldSnapshot(terrain);
    const persisted = sampleTerrainHeight(terrain, 0, 0);
    assert.equal(sampleTerrainHeightfield(snapshot, 0, 0), persisted);

    terrain.heightsBase64 = createDefaultTerrain([64, 64]).heightsBase64;
    assert.equal(sampleTerrainHeightfield(snapshot, 0, 0), persisted);
    assert.notEqual(sampleTerrainHeight(terrain, 0, 0), persisted);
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

  it('stores box regions in paint textures and exposes grass and shrub masks', () => {
    const terrain = createDefaultTerrain([100, 100]);
    const grass = addTerrainLayer(terrain, 'Grass paint');
    terrain.surfaceLayers.find((layer) => layer.id === grass)!.purpose = 'grass';
    paintTerrainLayerBox(terrain, grass, 10, -5, 20, 10, 1);
    const mask = terrainPaintMask(terrain, 'grass', [2, 2]);
    assert.ok(mask);
    assert.equal(mask?.size[0], 200);
    assert.ok(sampleTerrainPaintMask(mask, 20, -10) > 0.9);
    assert.equal(sampleTerrainPaintMask(mask, -80, 80), 0);
    assert.equal(terrainPaintMask(terrain, 'shrubs'), null);
  });
});
