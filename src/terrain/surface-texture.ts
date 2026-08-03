import { terrainByteField } from './heightfield.js';

export interface TerrainSurfaceTextureLayer {
  color: string;
  weightBase64: string;
  tileSize: number;
  texture: {
    pixels: Uint8ClampedArray;
    width: number;
    height: number;
  } | null;
}

export interface TerrainSurfaceTextureInput {
  resolution: number;
  /** Effective world-space terrain footprint after scene scaling. */
  size: readonly [number, number];
  layers: TerrainSurfaceTextureLayer[];
}

function hexColor(value: string): readonly [number, number, number] {
  const parsed = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  const color = parsed ? Number.parseInt(parsed[1]!, 16) : 0;
  return [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];
}

export function buildTerrainSurfaceTexture(input: TerrainSurfaceTextureInput): Uint8Array {
  const fields = input.layers.map((layer) => ({
    ...layer,
    colorChannels: hexColor(layer.color),
    weights: terrainByteField(layer.weightBase64),
  }));
  const result = new Uint8Array(input.resolution ** 2 * 4);
  for (let z = 0; z < input.resolution; z++) for (let x = 0; x < input.resolution; x++) {
    const sample = z * input.resolution + x;
    let total = 0;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (const field of fields) {
      const weight = field.weights[sample]!;
      total += weight;
      if (field.texture) {
        const repeatsX = input.size[0] / Math.max(0.01, field.tileSize);
        const repeatsZ = input.size[1] / Math.max(0.01, field.tileSize);
        const u = ((x / (input.resolution - 1) * repeatsX) % 1 + 1) % 1;
        const v = ((z / (input.resolution - 1) * repeatsZ) % 1 + 1) % 1;
        const pixel = (
          Math.min(field.texture.height - 1, Math.floor(v * field.texture.height)) * field.texture.width +
          Math.min(field.texture.width - 1, Math.floor(u * field.texture.width))
        ) * 4;
        red += field.texture.pixels[pixel]! / 255 * weight;
        green += field.texture.pixels[pixel + 1]! / 255 * weight;
        blue += field.texture.pixels[pixel + 2]! / 255 * weight;
      } else {
        red += field.colorChannels[0] * weight;
        green += field.colorChannels[1] * weight;
        blue += field.colorChannels[2] * weight;
      }
    }
    const scale = total > 0 ? 255 / total : 0;
    result[sample * 4] = Math.round(red * scale);
    result[sample * 4 + 1] = Math.round(green * scale);
    result[sample * 4 + 2] = Math.round(blue * scale);
    result[sample * 4 + 3] = 255;
  }
  return result;
}
