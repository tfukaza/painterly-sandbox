export interface TerrainChunkGeometryInput {
  resolution: number;
  size: readonly [number, number];
  chunkSize: number;
  heights: Float32Array;
  holes: Uint8Array;
  chunks: readonly TerrainChunkSpec[];
}

export interface TerrainChunkSpec {
  chunkX: number;
  chunkZ: number;
  level: number;
}

export interface TerrainChunkGeometry {
  chunkX: number;
  chunkZ: number;
  level: number;
  step: number;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

/**
 * Compute outward normals using Babylon's left-handed facet convention. The
 * renderer-facing terrain winding is clockwise when viewed from above, so its
 * outward normal is the inverse of the usual right-handed cross product.
 */
function computeNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let index = 0; index < indices.length; index += 3) {
    const a = indices[index]! * 3;
    const b = indices[index + 1]! * 3;
    const c = indices[index + 2]! * 3;
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    const nx = uz * vy - uy * vz;
    const ny = ux * vz - uz * vx;
    const nz = uy * vx - ux * vy;
    for (const offset of [a, b, c]) {
      normals[offset] = normals[offset]! + nx;
      normals[offset + 1] = normals[offset + 1]! + ny;
      normals[offset + 2] = normals[offset + 2]! + nz;
    }
  }
  for (let index = 0; index < normals.length; index += 3) {
    const length = Math.hypot(normals[index]!, normals[index + 1]!, normals[index + 2]!);
    if (length > 0) {
      normals[index] = normals[index]! / length;
      normals[index + 1] = normals[index + 1]! / length;
      normals[index + 2] = normals[index + 2]! / length;
    } else {
      normals[index + 1] = 1;
    }
  }
  return normals;
}

export function buildTerrainChunkGeometry(
  input: TerrainChunkGeometryInput,
): TerrainChunkGeometry[] {
  const output: TerrainChunkGeometry[] = [];
  const { resolution, size, chunkSize, heights, holes } = input;
  for (const spec of input.chunks) {
    const step = 2 ** spec.level;
    if (chunkSize % step !== 0) continue;
    const startX = spec.chunkX * chunkSize;
    const startZ = spec.chunkZ * chunkSize;
    const cells = chunkSize / step;
    const verticesPerEdge = cells + 1;
    const positions = new Float32Array(verticesPerEdge * verticesPerEdge * 3);
    const uvs = new Float32Array(verticesPerEdge * verticesPerEdge * 2);
    let positionOffset = 0;
    let uvOffset = 0;
    for (let localZ = 0; localZ <= chunkSize; localZ += step) {
      for (let localX = 0; localX <= chunkSize; localX += step) {
        const sampleX = startX + localX;
        const sampleZ = startZ + localZ;
        positions[positionOffset++] = sampleX / (resolution - 1) * size[0] - size[0] / 2;
        positions[positionOffset++] = heights[sampleZ * resolution + sampleX]!;
        positions[positionOffset++] = sampleZ / (resolution - 1) * size[1] - size[1] / 2;
        uvs[uvOffset++] = sampleX / (resolution - 1);
        uvs[uvOffset++] = sampleZ / (resolution - 1);
      }
    }
    const indexValues: number[] = [];
    for (let z = 0; z < cells; z++) for (let x = 0; x < cells; x++) {
      const sampleX = startX + x * step;
      const sampleZ = startZ + z * step;
      let open = false;
      for (let dz = 0; dz <= step && !open; dz++) for (let dx = 0; dx <= step; dx++) {
        if (holes[(sampleZ + dz) * resolution + sampleX + dx]! > 127) {
          open = true;
          break;
        }
      }
      if (open) continue;
      const a = z * verticesPerEdge + x;
      const b = a + 1;
      const c = a + verticesPerEdge;
      const d = c + 1;
      // Match Babylon's renderer-facing ground winding for rows whose world Z
      // increases. Steep sculpted slopes are rendered two-sided by the ground
      // material, so a slope turning away from the camera cannot expose sky.
      indexValues.push(a, b, c, b, d, c);
    }
    const indices = Uint32Array.from(indexValues);
    output.push({
      ...spec,
      step,
      positions,
      normals: computeNormals(positions, indices),
      uvs,
      indices,
    });
  }
  return output;
}
