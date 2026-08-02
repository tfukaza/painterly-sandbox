import {
  DEFAULT_TERRAIN_LAYER_IDS,
  createTerrainLayerId,
  createWaterBodyId,
  type TerrainLayerId,
} from '../project/ids.js';
import { base64ToBytes, bytesToBase64 } from '../project/model-assets.js';
import { PROJECT_TERRAIN_VERSION, type ProjectTerrainV1 } from '../project/types.js';

export const DEFAULT_TERRAIN_RESOLUTION = 129;
export const DEFAULT_TERRAIN_CHUNK_SIZE = 32;

function float32Base64(values: Float32Array): string {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < values.length; index++)
    view.setFloat32(index * 4, values[index]!, true);
  return bytesToBase64(bytes);
}

export function terrainHeights(terrain: ProjectTerrainV1): Float32Array {
  const bytes = base64ToBytes(terrain.heightsBase64);
  const values = new Float32Array(bytes.byteLength / 4);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let index = 0; index < values.length; index++)
    values[index] = view.getFloat32(index * 4, true);
  return values;
}

export function terrainByteField(value: string): Uint8Array {
  return base64ToBytes(value);
}

export function createDefaultTerrain(size: [number, number], baseHeight = 0): ProjectTerrainV1 {
  const sampleCount = DEFAULT_TERRAIN_RESOLUTION ** 2;
  const heights = new Float32Array(sampleCount);
  heights.fill(baseHeight);
  const meadow = new Uint8Array(sampleCount);
  meadow.fill(255);
  return {
    version: PROJECT_TERRAIN_VERSION,
    kind: 'heightfield',
    size: [...size],
    resolution: DEFAULT_TERRAIN_RESOLUTION,
    chunkSize: DEFAULT_TERRAIN_CHUNK_SIZE,
    heightsBase64: float32Base64(heights),
    holeMaskBase64: bytesToBase64(new Uint8Array(sampleCount)),
    surfaceLayers: [
      { id: DEFAULT_TERRAIN_LAYER_IDS.meadow, name: 'Meadow', color: '#668b45', textureId: null, uvScale: 12 },
      { id: DEFAULT_TERRAIN_LAYER_IDS.soil, name: 'Soil', color: '#8a6845', textureId: null, uvScale: 10 },
      { id: DEFAULT_TERRAIN_LAYER_IDS.rock, name: 'Rock', color: '#7b8079', textureId: null, uvScale: 8 },
    ],
    splatMaps: {
      [DEFAULT_TERRAIN_LAYER_IDS.meadow]: bytesToBase64(meadow),
      [DEFAULT_TERRAIN_LAYER_IDS.soil]: bytesToBase64(new Uint8Array(sampleCount)),
      [DEFAULT_TERRAIN_LAYER_IDS.rock]: bytesToBase64(new Uint8Array(sampleCount)),
    },
    waterBodies: [],
    lod: { levels: 3, distanceScale: 1.5 },
  };
}

export type TerrainSculptMode = 'raise' | 'lower' | 'smooth' | 'flatten';

export interface TerrainBrush {
  radius: number;
  strength: number;
  falloff: number;
}

function sampleCoordinates(terrain: ProjectTerrainV1, worldX: number, worldZ: number): [number, number] {
  return [
    (worldX / terrain.size[0] + 0.5) * (terrain.resolution - 1),
    (worldZ / terrain.size[1] + 0.5) * (terrain.resolution - 1),
  ];
}

function forBrushSamples(
  terrain: ProjectTerrainV1,
  worldX: number,
  worldZ: number,
  radius: number,
  visit: (index: number, influence: number) => void,
): void {
  const [centerX, centerZ] = sampleCoordinates(terrain, worldX, worldZ);
  const radiusX = radius / terrain.size[0] * (terrain.resolution - 1);
  const radiusZ = radius / terrain.size[1] * (terrain.resolution - 1);
  const minimumX = Math.max(0, Math.floor(centerX - radiusX));
  const maximumX = Math.min(terrain.resolution - 1, Math.ceil(centerX + radiusX));
  const minimumZ = Math.max(0, Math.floor(centerZ - radiusZ));
  const maximumZ = Math.min(terrain.resolution - 1, Math.ceil(centerZ + radiusZ));
  for (let z = minimumZ; z <= maximumZ; z++) {
    for (let x = minimumX; x <= maximumX; x++) {
      const distance = Math.hypot(
        (x - centerX) / Math.max(radiusX, 0.0001),
        (z - centerZ) / Math.max(radiusZ, 0.0001),
      );
      if (distance > 1) continue;
      visit(z * terrain.resolution + x, 1 - distance);
    }
  }
}

export function sculptTerrain(
  terrain: ProjectTerrainV1,
  worldX: number,
  worldZ: number,
  brush: TerrainBrush,
  mode: TerrainSculptMode,
  flattenHeight = 0,
): void {
  const heights = terrainHeights(terrain);
  const original = mode === 'smooth' ? heights.slice() : heights;
  forBrushSamples(terrain, worldX, worldZ, brush.radius, (index, radial) => {
    const influence = Math.pow(radial, Math.max(0.1, brush.falloff)) * brush.strength;
    if (mode === 'raise') heights[index] = Math.min(128, heights[index]! + influence);
    else if (mode === 'lower') heights[index] = Math.max(-128, heights[index]! - influence);
    else if (mode === 'flatten') heights[index] = heights[index]! + (flattenHeight - heights[index]!) * Math.min(1, influence);
    else {
      const x = index % terrain.resolution;
      const z = Math.floor(index / terrain.resolution);
      let sum = 0;
      let count = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const sx = Math.max(0, Math.min(terrain.resolution - 1, x + dx));
        const sz = Math.max(0, Math.min(terrain.resolution - 1, z + dz));
        sum += original[sz * terrain.resolution + sx]!;
        count++;
      }
      heights[index] = heights[index]! + (sum / count - heights[index]!) * Math.min(1, influence);
    }
  });
  terrain.heightsBase64 = float32Base64(heights);
}

export function paintTerrainLayer(
  terrain: ProjectTerrainV1,
  layerId: TerrainLayerId,
  worldX: number,
  worldZ: number,
  brush: TerrainBrush,
): void {
  if (!terrain.surfaceLayers.some((layer) => layer.id === layerId)) return;
  const maps = new Map(terrain.surfaceLayers.map((layer) => [
    layer.id,
    terrainByteField(terrain.splatMaps[layer.id]!),
  ]));
  forBrushSamples(terrain, worldX, worldZ, brush.radius, (index, radial) => {
    const target = Math.round(255 * Math.min(1, Math.pow(radial, brush.falloff) * brush.strength));
    const selected = maps.get(layerId)!;
    selected[index] = Math.max(selected[index]!, target);
    let totalOther = 0;
    for (const [id, map] of maps) if (id !== layerId) totalOther += map[index]!;
    const remaining = 255 - selected[index]!;
    for (const [id, map] of maps) if (id !== layerId)
      map[index] = totalOther > 0 ? Math.round(map[index]! / totalOther * remaining) : 0;
  });
  for (const [id, map] of maps) terrain.splatMaps[id] = bytesToBase64(map);
}

export function paintTerrainHole(
  terrain: ProjectTerrainV1,
  worldX: number,
  worldZ: number,
  radius: number,
  open: boolean,
): void {
  const mask = terrainByteField(terrain.holeMaskBase64);
  forBrushSamples(terrain, worldX, worldZ, radius, (index, radial) => {
    if (radial > 0.25) mask[index] = open ? 255 : 0;
  });
  terrain.holeMaskBase64 = bytesToBase64(mask);
}

export function addTerrainLayer(terrain: ProjectTerrainV1, name = 'Surface layer'): TerrainLayerId {
  const id = createTerrainLayerId();
  terrain.surfaceLayers.push({ id, name, color: '#808080', textureId: null, uvScale: 10 });
  terrain.splatMaps[id] = bytesToBase64(new Uint8Array(terrain.resolution ** 2));
  return id;
}

export function addWaterBody(terrain: ProjectTerrainV1, height = 0): void {
  terrain.waterBodies.push({
    id: createWaterBodyId(),
    name: `Water ${terrain.waterBodies.length + 1}`,
    height,
    color: '#5b91a5',
    opacity: 0.72,
    position: [0, 0],
    size: [terrain.size[0] * 0.5, terrain.size[1] * 0.5],
  });
}

export function sampleTerrainHeight(terrain: ProjectTerrainV1, worldX: number, worldZ: number): number {
  const heights = terrainHeights(terrain);
  const [sampleX, sampleZ] = sampleCoordinates(terrain, worldX, worldZ);
  const x0 = Math.max(0, Math.min(terrain.resolution - 1, Math.floor(sampleX)));
  const z0 = Math.max(0, Math.min(terrain.resolution - 1, Math.floor(sampleZ)));
  const x1 = Math.min(terrain.resolution - 1, x0 + 1);
  const z1 = Math.min(terrain.resolution - 1, z0 + 1);
  const tx = sampleX - x0;
  const tz = sampleZ - z0;
  const top = heights[z0 * terrain.resolution + x0]! * (1 - tx) + heights[z0 * terrain.resolution + x1]! * tx;
  const bottom = heights[z1 * terrain.resolution + x0]! * (1 - tx) + heights[z1 * terrain.resolution + x1]! * tx;
  return top * (1 - tz) + bottom * tz;
}
