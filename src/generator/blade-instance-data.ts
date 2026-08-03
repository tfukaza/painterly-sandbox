import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type {
  CompiledGrassLayer,
  CompiledGroundNormal,
  IllustrationGroundSettings,
  LightingSettings,
} from './config.js';
import {
  countForFieldDensity,
  MAX_GRASS_BLADE_WORLD_HEIGHT,
  scaleWithinWorldHeight,
} from './config.js';
import {
  bladeDensityProbability,
  bladeTiltRadians,
  bladeWindInfluenceMultiplier,
} from './blade-patch-noise.js';
import { compileColorExpr, compileFieldExpr, compileVectorExpr } from './field-expr.js';
import {
  contourPlacementWeight,
  illustrationBandThreshold,
  terrainSunDirection,
} from './illustration-shading-math.js';
import { createGroundNormalField } from './terrain-normal.js';
import {
  sampleTerrainPaintMask,
  sampleTerrainHeightfield,
  type TerrainPaintMaskSnapshot,
  type TerrainHeightfieldSnapshot,
} from '../terrain/heightfield.js';

export interface BladeInstanceBuildInput {
  layer: CompiledGrassLayer;
  fieldSize: number;
  terrain: TerrainHeightfieldSnapshot | null;
  paintMask: TerrainPaintMaskSnapshot | null;
  fieldOrigin: readonly [number, number];
  groundNormal: CompiledGroundNormal | null;
  lighting: LightingSettings;
  illustration: IllustrationGroundSettings;
  specimen: boolean;
}

export interface BladeInstanceData {
  matrices: Float32Array;
  instanceColors: Float32Array;
  rootOverrideColors: Float32Array;
  rootColors: Float32Array;
  tipColors: Float32Array;
  bendAndWind: Float32Array;
  accepted: number;
  candidateCount: number;
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function hashLayerId(id: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Builds static thin-instance attributes without touching a Scene or WebGL.
 * This is deliberately a serializable function so it can run in either a
 * browser Worker or the synchronous fallback used by tests/SSR.
 */
export function buildBladeInstanceData(input: BladeInstanceBuildInput): BladeInstanceData {
  const { layer, fieldSize: spread, specimen } = input;
  const [originX, originZ] = input.fieldOrigin;
  const blade = layer.params;
  const material = layer.material;
  const model = layer.models[0]!.params;
  const count = specimen ? 1 : countForFieldDensity(blade.density, spread);
  const side = Math.ceil(Math.sqrt(count));
  const cell = spread / side;
  const matrices = new Float32Array(count * 16);
  const instanceColors = new Float32Array(count * 4);
  const rootOverrideColors = new Float32Array(count * 3);
  const rootColors = new Float32Array(count * 3);
  const tipColors = new Float32Array(count * 3);
  const bendAndWind = new Float32Array(count * 2);

  const layerSalt = hashLayerId(layer.id);
  const positionRandom = seeded(blade.seed ^ 0xb1ade ^ layerSalt);
  const densityRandom = seeded(blade.seed ^ 0xd31517 ^ layerSalt);
  const scaleRandom = seeded(blade.seed ^ 0x5ca1e ^ layerSalt);
  const directionRandom = seeded(blade.seed ^ 0xd1cec7 ^ layerSalt);
  const tiltRandom = seeded(blade.seed ^ 0x7117 ^ layerSalt);
  const bendRandom = seeded(blade.seed ^ 0xb3ed ^ layerSalt);
  const windInfluenceRandom = seeded(blade.seed ^ 0x71d5e7 ^ layerSalt);
  const matrix = Matrix.Identity();
  const scaleVector = new Vector3();
  const position = new Vector3();
  const rotation = Quaternion.Identity();
  const baseTilt = (blade.tiltDegrees * Math.PI) / 180;
  const tiltVariation = (blade.tiltVariationDegrees * Math.PI) / 180;
  const directionJitter = (blade.tiltDirectionJitterDegrees * Math.PI) / 180;
  const baseBend = (model.tipAngleDegrees * Math.PI) / 180;
  const bendJitter = (blade.bendJitterDegrees * Math.PI) / 180;
  const sampleHeight = compileFieldExpr(layer.fields.height);
  const densityMatchesHeight = JSON.stringify(layer.fields.density) === JSON.stringify(layer.fields.height);
  const sampleDensity = densityMatchesHeight ? null : compileFieldExpr(layer.fields.density);
  const sampleTilt = compileVectorExpr(layer.fields.tiltDirection);
  const sampleWindInfluence = compileFieldExpr(layer.fields.windInfluence);
  const sampleScale = layer.fields.scale ? compileFieldExpr(layer.fields.scale) : null;
  const sampleBend = layer.fields.bend ? compileFieldExpr(layer.fields.bend) : null;
  const sampleRootColor = compileColorExpr(material.rootColorExpr);
  const sampleTipColor = compileColorExpr(material.tipColorExpr);
  const contourPlacementActive = !specimen;
  const normalField = createGroundNormalField(input.groundNormal);
  const contourSun = contourPlacementActive ? terrainSunDirection(input.lighting) : null;
  const contourThreshold = contourPlacementActive
    ? illustrationBandThreshold(input.lighting, input.illustration.bandOffset)
    : 0;

  let accepted = 0;
  for (let index = 0; index < count; index++) {
    const column = index % side;
    const row = Math.floor(index / side);
    const jitterX = specimen ? 0 : (positionRandom() - 0.5) * cell * 0.78;
    const jitterZ = specimen ? 0 : (positionRandom() - 0.5) * cell * 0.78;
    const densityRoll = densityRandom();
    const scaleRoll = scaleRandom();
    const bladeDirectionJitter = (directionRandom() * 2 - 1) * directionJitter;
    const bladeTiltJitter = (tiltRandom() * 2 - 1) * tiltVariation;
    const bendRoll = bendRandom();
    const windInfluenceRoll = specimen ? 1 : windInfluenceRandom();
    const x = specimen ? 0 : -spread / 2 + (column + 0.5) * cell + jitterX;
    const z = specimen ? 0 : -spread / 2 + (row + 0.5) * cell + jitterZ;
    const worldX = x + originX;
    const worldZ = z + originZ;
    const scale = specimen
      ? 1
      : 1 + ((sampleScale ? sampleScale(x, z) : scaleRoll) * 2 - 1) * blade.scaleVariation;
    const bladeBendJitter = specimen ? 0 : (bendRoll * 2 - 1) * bendJitter;
    const bendField = sampleBend ? Math.max(0, Math.min(1, sampleBend(x, z))) : 1;
    const bendModifier = blade.bendModifier * bendField;
    const heightGrowth = sampleHeight(x, z);
    const densityGrowth = sampleDensity ? sampleDensity(x, z) : heightGrowth;
    const windInfluence = bladeWindInfluenceMultiplier(
      sampleWindInfluence(x, z),
      blade.windInfluenceRandomness,
      windInfluenceRoll,
    );
    const heightFactor = specimen
      ? 1
      : Math.max(0.12, 1 + blade.growthHeightVariation * (heightGrowth * 2 - 1));
    const densityProbability = bladeDensityProbability(
      densityGrowth,
      blade.growthDensityVariation,
      blade.growthDensityExponent,
    );
    const placementWeight = contourSun
      ? contourPlacementWeight(
          x,
          z,
          normalField.sampleElevation,
          contourSun,
          contourThreshold,
          input.illustration,
        )
      : 1;
    const paintWeight = specimen ? 1 : sampleTerrainPaintMask(input.paintMask, x, z);
    if (!specimen && densityRoll > densityProbability * placementWeight * paintWeight) continue;

    const tiltMap = sampleTilt(x, z);
    const yaw = specimen
      ? 0
      : Math.atan2(tiltMap.r * 2 - 1, tiltMap.g * 2 - 1) + bladeDirectionJitter;
    const lean = specimen ? 0 : bladeTiltRadians(baseTilt, tiltMap.b, bladeTiltJitter);
    Quaternion.RotationYawPitchRollToRef(yaw, lean, 0, rotation);
    const requestedHeightScale = Math.max(blade.growthMinimumHeightScale, scale * heightFactor);
    const retainedHeightScale = scaleWithinWorldHeight(
      model.height,
      requestedHeightScale,
      MAX_GRASS_BLADE_WORLD_HEIGHT,
    );
    const retainedWidthScale = scaleWithinWorldHeight(
      model.height,
      scale,
      MAX_GRASS_BLADE_WORLD_HEIGHT,
    );
    scaleVector.set(retainedWidthScale, retainedHeightScale, retainedWidthScale);
    position.set(
      worldX,
      (specimen || !input.terrain ? 0 : sampleTerrainHeightfield(input.terrain, x, z)) + blade.groundOffset,
      worldZ,
    );
    Matrix.ComposeToRef(scaleVector, rotation, position, matrix);
    matrix.copyToArray(matrices, accepted * 16);
    const relativeHeight = Math.max(0, Math.min(2, retainedHeightScale));
    const heightBendMultiplier = 1 + (relativeHeight - 1) * blade.bendHeightInfluence;
    const bendAndWindOffset = accepted * 2;
    bendAndWind[bendAndWindOffset] = specimen
      ? Math.max(0, Math.min(Math.PI / 2, baseBend))
      : Math.max(
          0,
          Math.min(Math.PI / 3, (baseBend * heightBendMultiplier + bladeBendJitter) * bendModifier),
        );
    bendAndWind[bendAndWindOffset + 1] = windInfluence;
    const colorOffset = accepted * 4;
    const rootColor = sampleRootColor(x, z);
    const tipColor = sampleTipColor(x, z);
    const colorTriplet = accepted * 3;
    rootColors[colorTriplet] = rootColor.r;
    rootColors[colorTriplet + 1] = rootColor.g;
    rootColors[colorTriplet + 2] = rootColor.b;
    tipColors[colorTriplet] = tipColor.r;
    tipColors[colorTriplet + 1] = tipColor.g;
    tipColors[colorTriplet + 2] = tipColor.b;
    instanceColors[colorOffset] = 1;
    instanceColors[colorOffset + 1] = 1;
    instanceColors[colorOffset + 2] = 1;
    instanceColors[colorOffset + 3] = 1;
    accepted++;
  }

  return {
    matrices,
    instanceColors,
    rootOverrideColors,
    rootColors,
    tipColors,
    bendAndWind,
    accepted,
    candidateCount: count,
  };
}
