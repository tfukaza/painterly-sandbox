import { Effect } from '@babylonjs/core/Materials/effect.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import '@babylonjs/core/Shaders/ShadersInclude/clipPlaneFragment.js';
import '@babylonjs/core/Shaders/ShadersInclude/clipPlaneFragmentDeclaration.js';
import '@babylonjs/core/Shaders/ShadersInclude/clipPlaneVertex.js';
import '@babylonjs/core/Shaders/ShadersInclude/clipPlaneVertexDeclaration.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { Vector2, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js';
import type { BladeBendProfile } from '../../generator/blade-geometry.js';
import {
  applyIllustrationShadingUniforms,
  attachPropShadow,
  brushFallbackTexture,
  PROP_SHADOW_SAMPLER,
  PROP_SHADOW_UNIFORMS,
  registerShaders as registerIllustrationShaders,
  type IllustrationShadingConfig,
} from '../../generator/illustration-material.js';

const PROP_SHADOW_VERTEX = `
  if (propShadowStrength > 0.0) {
    vPositionFromLight = propShadowLightMatrix * worldPos;
    vDepthMetric = (vPositionFromLight.z + propShadowDepthValues.x) / propShadowDepthValues.y;
  } else {
    vPositionFromLight = vec4(0.0, 0.0, 0.0, 1.0);
    vDepthMetric = -1.0;
  }
`;

const IBR_GRASS_VERTEX_SHADER = `
precision highp float;
#include<clipPlaneVertexDeclaration>
attribute vec3 position;
attribute vec2 bladeBend;
attribute float bladeRowIndex;
attribute vec3 bladeTipColor;
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform mat4 propShadowLightMatrix;
uniform vec2 propShadowDepthValues;
uniform float propShadowStrength;
uniform float bladeAuthoredHeight;
uniform float bladeSegmentLengths[12];
uniform float bladeSegmentAngleWeights[12];
uniform float ilWindSeed;
uniform float ilWindAzimuth;
uniform vec2 ilWindOffset;
uniform vec4 ilWindParams;
varying vec3 vRootWorld;
varying float vHeightRatio;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
varying vec3 vBladeTipColor;

vec3 ilWindHash(vec2 lattice) {
  vec3 projections = vec3(
    dot(lattice, vec2(127.1, 311.7)),
    dot(lattice, vec2(269.5, 183.3)),
    dot(lattice, vec2(419.2, 371.9))
  );
  vec3 seedOffset = ilWindSeed * vec3(0.1031, 0.11369, 0.13787);
  return fract(sin(projections + seedOffset) * 43758.5453);
}
vec3 ilWindNoise(vec2 point) {
  vec2 cell = floor(point);
  vec2 local = fract(point);
  vec2 smoothLocal = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
  vec3 lower = mix(ilWindHash(cell), ilWindHash(cell + vec2(1.0, 0.0)), smoothLocal.x);
  vec3 upper = mix(ilWindHash(cell + vec2(0.0, 1.0)), ilWindHash(cell + vec2(1.0)), smoothLocal.x);
  return mix(lower, upper, smoothLocal.y);
}
vec3 ilRotateAroundAxis(vec3 value, vec3 axis, float angle) {
  float cosine = cos(angle);
  float sine = sin(angle);
  return value * cosine + cross(axis, value) * sine + axis * dot(axis, value) * (1.0 - cosine);
}

void main() {
  #include<instancesVertex>
  vec3 positionUpdated = position;
  if (bladeSegmentLengths[0] > 0.0) {
    vec2 bentCenter = vec2(0.0);
    for (int bladeSegment = 0; bladeSegment < 12; bladeSegment++) {
      float segmentActive = step(float(bladeSegment) + 0.5, bladeRowIndex);
      float segmentAngle = bladeBend.x * bladeSegmentAngleWeights[bladeSegment];
      bentCenter += vec2(cos(segmentAngle), sin(segmentAngle))
        * (bladeSegmentLengths[bladeSegment] * segmentActive);
    }
    positionUpdated.y = bentCenter.x;
    positionUpdated.z = bentCenter.y;
  }
  vec4 worldPos = finalWorld * vec4(positionUpdated, 1.0);
  vRootWorld = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  vHeightRatio = clamp(position.y / max(bladeAuthoredHeight, 0.001), 0.0, 1.0);
  vBladeTipColor = bladeTipColor;
  if (ilWindParams.x > 0.0 && position.y > 0.0001) {
    vec2 travel = vec2(cos(ilWindAzimuth), sin(ilWindAzimuth));
    vec2 point = (vRootWorld.xz - ilWindOffset) / max(ilWindParams.y, 0.0001);
    vec3 gust = ilWindNoise(point);
    vec2 encoded = gust.rg * 2.0 - 1.0;
    float encodedLength = length(encoded);
    vec2 localDirection = encodedLength > 0.0001 ? encoded / encodedLength : travel;
    vec2 mixed = mix(localDirection, travel, ilWindParams.z);
    float mixedLength = length(mixed);
    vec2 direction = mixedLength > 0.0001 ? mixed / mixedLength : travel;
    float magnitude = pow(gust.b, ilWindParams.w);
    float angle = ilWindParams.x * magnitude * bladeBend.y;
    vec3 axis = normalize(vec3(direction.y, 0.0, -direction.x));
    worldPos.xyz = vRootWorld + ilRotateAroundAxis(worldPos.xyz - vRootWorld, axis, angle);
  }
${PROP_SHADOW_VERTEX}
  #include<clipPlaneVertex>
  gl_Position = viewProjection * worldPos;
}
`;

const IBR_GRASS_FRAGMENT_SHADER = `
precision highp float;
#include<clipPlaneFragmentDeclaration>
#include<illustrationBandFunctions>
#include<illustrationEdgeBreakFunctions>
#include<illustrationPropShadowFunctions>
varying vec3 vRootWorld;
varying float vHeightRatio;
varying vec4 vPositionFromLight;
varying float vDepthMetric;
varying vec3 vBladeTipColor;
uniform sampler2D groundTexture;
uniform sampler2D terrainNormalTexture;
uniform sampler2D edgeBrushTexture;
uniform sampler2D shadeRampTexture;
uniform sampler2D shadeNoiseTexture;
uniform highp sampler2DShadow propShadowSampler;
uniform vec2 propShadowMapSizeAndInverse;
uniform float propShadowStrength;
uniform vec3 sunDirection;
uniform vec3 bandParams;
uniform vec4 edgeBreakParams;
uniform float bladeWorldSize;
uniform float bladeTipLift;
uniform vec3 bladeHighlightParams;
void main() {
  #include<clipPlaneFragment>
  vec2 uv = vRootWorld.xz / bladeWorldSize + 0.5;
  vec3 paint = texture2D(groundTexture, uv).rgb;
  vec3 tangentGroundNormal = texture2D(terrainNormalTexture, uv).rgb * 2.0 - 1.0;
  vec3 groundNormal = normalize(
    vec3(tangentGroundNormal.x, tangentGroundNormal.z, tangentGroundNormal.y)
  );
  float jag = illustrationEdgeBreak(vRootWorld.xz, edgeBrushTexture, edgeBreakParams);
  float factor = illustrationShadeFactor(
    groundNormal,
    sunDirection,
    bandParams.x + jag,
    bandParams.y,
    bandParams.z
  );
  float visibility = illustrationPropShadow(
    vPositionFromLight,
    vDepthMetric,
    propShadowSampler,
    propShadowMapSizeAndInverse,
    propShadowStrength
  );
  factor = min(factor, mix(1.0, visibility, propShadowStrength));
  float shadeNoise = texture2D(shadeNoiseTexture, uv).r;
  factor = clamp(factor + (shadeNoise - 0.5) * (1.0 - factor), 0.0, 1.0);
  vec3 tint = texture2D(shadeRampTexture, vec2(factor, 0.5)).rgb;
  vec3 color = paint * tint;
  color *= mix(1.0, bladeTipLift, vHeightRatio);
  vec3 highlightColor = pow(max(vBladeTipColor, vec3(0.0)), vec3(1.0 / 2.2));
  float highlightFade = smoothstep(
    bladeHighlightParams.y,
    bladeHighlightParams.z,
    vHeightRatio
  );
  color = mix(color, highlightColor, highlightFade * bladeHighlightParams.x * factor);
  gl_FragColor = vec4(color, 1.0);
}
`;

let registered = false;

function registerIbrGrassShaders(): void {
  if (registered) return;
  registerIllustrationShaders();
  registered = true;
  Effect.ShadersStore['ibrGrassVertexShader'] = IBR_GRASS_VERTEX_SHADER;
  Effect.ShadersStore['ibrGrassFragmentShader'] = IBR_GRASS_FRAGMENT_SHADER;
}

/** Terrain-owned IBR material; deliberately absent from object material assets. */
export class IbrGrassMaterial extends ShaderMaterial {
  private windSpeed = 0;
  private windAzimuthRadians = 0;
  private windOffsetX = 0;
  private windOffsetZ = 0;

  constructor(
    scene: Scene,
    layerId: string,
    groundTexture: BaseTexture,
    terrainNormalTexture: BaseTexture,
    shadeRampTexture: BaseTexture,
    shadeNoiseTexture: BaseTexture,
    worldSize: number,
  ) {
    registerIbrGrassShaders();
    super(`ibr-grass-material:${layerId}`, scene, 'ibrGrass', {
      attributes: ['position', 'bladeBend', 'bladeRowIndex', 'bladeTipColor'],
      uniforms: [
        'world',
        'viewProjection',
        'sunDirection',
        'bandParams',
        'edgeBreakParams',
        'bladeWorldSize',
        'bladeTipLift',
        'bladeAuthoredHeight',
        'bladeSegmentLengths',
        'bladeSegmentAngleWeights',
        'bladeHighlightParams',
        'ilWindSeed',
        'ilWindAzimuth',
        'ilWindOffset',
        'ilWindParams',
        ...PROP_SHADOW_UNIFORMS,
      ],
      samplers: [
        'groundTexture',
        'terrainNormalTexture',
        'edgeBrushTexture',
        'shadeRampTexture',
        'shadeNoiseTexture',
        PROP_SHADOW_SAMPLER,
      ],
      useClipPlane: null,
    });
    this.setFloat('propShadowStrength', 1);
    this.backFaceCulling = true;
    this.setTexture('groundTexture', groundTexture);
    this.setTexture('terrainNormalTexture', terrainNormalTexture);
    this.setTexture('edgeBrushTexture', brushFallbackTexture(scene));
    this.setTexture('shadeRampTexture', shadeRampTexture);
    this.setTexture('shadeNoiseTexture', shadeNoiseTexture);
    this.setFloat('bladeWorldSize', worldSize);
    this.setFloat('bladeTipLift', 1.06);
    this.setFloat('bladeAuthoredHeight', 1);
    this.setVector3('sunDirection', new Vector3(0, 1, 0));
    this.setVector3('bandParams', new Vector3(0.25, 0.06, 0));
    this.setVector4('edgeBreakParams', new Vector4(0.35, 0.12, 0.05, 0));
    this.setVector3('bladeHighlightParams', new Vector3(0, 0.35, 0.7));
    this.setFloat('ilWindSeed', 0);
    this.setFloat('ilWindAzimuth', 0);
    this.setVector2('ilWindOffset', new Vector2(0, 0));
    this.setVector4('ilWindParams', new Vector4(0, 12, 0.5, 1));
  }

  setAuthoredHeight(height: number): void {
    this.setFloat('bladeAuthoredHeight', Math.max(0.001, height));
  }

  setGroundTexture(texture: BaseTexture): void {
    this.setTexture('groundTexture', texture);
  }

  setBendProfile(profile: BladeBendProfile): void {
    const lengths = new Array<number>(12).fill(0);
    const weights = new Array<number>(12).fill(0);
    profile.segmentLengths.slice(0, 12).forEach((value, index) => (lengths[index] = value));
    profile.segmentAngleWeights.slice(0, 12).forEach((value, index) => (weights[index] = value));
    this.setFloats('bladeSegmentLengths', lengths);
    this.setFloats('bladeSegmentAngleWeights', weights);
  }

  setWind(
    seed: number,
    patchSize: number,
    tiltDegrees: number,
    layerInfluence: number,
    azimuthDegrees: number,
    directionBias: number,
    bendExponent: number,
    speed: number,
  ): void {
    this.windAzimuthRadians = (azimuthDegrees * Math.PI) / 180;
    this.windSpeed = Math.max(0, speed);
    this.setFloat('ilWindSeed', seed);
    this.setFloat('ilWindAzimuth', this.windAzimuthRadians);
    this.setVector4(
      'ilWindParams',
      new Vector4(
        Math.max(0, (tiltDegrees * Math.PI) / 180) * Math.max(0, layerInfluence),
        Math.max(0.0001, patchSize),
        Math.max(0, Math.min(1, directionBias)),
        Math.max(0.05, bendExponent),
      ),
    );
  }

  advanceWind(deltaSeconds: number): void {
    const step = Math.max(0, Math.min(0.05, Number.isFinite(deltaSeconds) ? deltaSeconds : 0));
    const distance = this.windSpeed * step;
    if (distance === 0) return;
    this.windOffsetX += Math.cos(this.windAzimuthRadians) * distance;
    this.windOffsetZ += Math.sin(this.windAzimuthRadians) * distance;
    this.setVector2('ilWindOffset', new Vector2(this.windOffsetX, this.windOffsetZ));
  }

  setHighlight(blend: number, fadeStart: number, fadeEnd: number): void {
    const safe = (value: number, fallback: number): number =>
      Number.isFinite(value) ? value : fallback;
    const start = Math.max(0, Math.min(1, safe(fadeStart, 0.35)));
    this.setVector3(
      'bladeHighlightParams',
      new Vector3(
        Math.max(0, Math.min(1, safe(blend, 0))),
        start,
        Math.max(start + 0.001, safe(fadeEnd, 0.7)),
      ),
    );
  }

  enablePropShadow(generator: ShadowGenerator): void {
    attachPropShadow(this, generator);
  }

  updateFromConfig(config: IllustrationShadingConfig): void {
    applyIllustrationShadingUniforms(this, config);
  }
}
