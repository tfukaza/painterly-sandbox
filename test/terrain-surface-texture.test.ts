import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildTerrainSurfaceTexture } from '../src/terrain/surface-texture.js';
import { bytesToBase64 } from '../src/project/model-assets.js';

describe('terrain surface texture worker data', () => {
  it('blends splat colors without renderer objects', () => {
    const result = buildTerrainSurfaceTexture({
      resolution: 2,
      size: [2, 2],
      layers: [
        { color: '#ff0000', weightBase64: bytesToBase64(Uint8Array.of(255, 0, 128, 255)), tileSize: 1, texture: null },
        { color: '#0000ff', weightBase64: bytesToBase64(Uint8Array.of(0, 255, 128, 255)), tileSize: 1, texture: null },
      ],
    });
    assert.deepEqual([...result.slice(0, 8)], [255, 0, 0, 255, 0, 0, 255, 255]);
    assert.deepEqual([...result.slice(8, 12)], [128, 0, 128, 255]);
  });

  it('keeps texture repeats fixed in world units when terrain size changes', () => {
    const texture = {
      width: 2,
      height: 1,
      pixels: Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 255, 255),
    };
    const small = buildTerrainSurfaceTexture({
      resolution: 5,
      size: [4, 4],
      layers: [{ color: '#ffffff', weightBase64: bytesToBase64(new Uint8Array(25).fill(255)), tileSize: 2, texture }],
    });
    const large = buildTerrainSurfaceTexture({
      resolution: 9,
      size: [8, 8],
      layers: [{ color: '#ffffff', weightBase64: bytesToBase64(new Uint8Array(81).fill(255)), tileSize: 2, texture }],
    });
    const smallOneMeterFromCenter = (2 * 5 + 3) * 4;
    const largeOneMeterFromCenter = (4 * 9 + 5) * 4;
    assert.deepEqual(
      [...small.slice(smallOneMeterFromCenter, smallOneMeterFromCenter + 4)],
      [...large.slice(largeOneMeterFromCenter, largeOneMeterFromCenter + 4)],
    );
  });
});
