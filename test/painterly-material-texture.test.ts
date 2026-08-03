import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Scene } from '@babylonjs/core/scene.js';
import {
  createPainterlyReflectionMaterial,
  setPainterlyReflectionSource,
} from '../src/reflection/painterly-material.js';

const materialSource = fs.readFileSync(
  'src/reflection/painterly-material.ts',
  'utf8',
);

interface ShaderMaterialBindings {
  _floats: Record<string, number>;
  _textures: Record<string, unknown>;
  _vectors2: Record<string, { x: number; y: number }>;
  _vectors3: Record<string, { x: number; y: number; z: number }>;
  _options: {
    samplers: string[];
    useClipPlane: boolean | null;
  };
}

function bindings(material: unknown): ShaderMaterialBindings {
  return material as ShaderMaterialBindings;
}

describe('painterly reflection material textures', () => {
  it('binds distinct 2D fallbacks beside the cubemap samplers', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const probe = new ReflectionProbe('test-reflection-probe', 1, scene);
    const reflection = probe.cubeTexture;
    const material = createPainterlyReflectionMaterial(scene, reflection);

    const activeTextures = material.getActiveTextures();
    assert.equal(activeTextures.includes(reflection), true);
    const baseColorFallback = activeTextures.find(
      (texture) => texture.name === 'painterly-base-color-fallback',
    );
    const planarFallback = activeTextures.find(
      (texture) => texture.name === 'painterly-planar-reflection-fallback',
    );
    assert.ok(baseColorFallback);
    assert.ok(planarFallback);
    assert.notEqual(planarFallback, baseColorFallback);
    assert.equal(baseColorFallback.name, 'painterly-base-color-fallback');
    assert.equal(baseColorFallback.getSize().width, 1);
    assert.equal(baseColorFallback.getSize().height, 1);
    assert.equal(planarFallback.getSize().width, 1);
    assert.equal(planarFallback.getSize().height, 1);

    const state = bindings(material);
    assert.deepEqual(state._options.samplers, [
      'uReflectionTex',
      'uEnvironmentTex',
      'uPlanarReflectionTex',
      'uBaseColorTex',
    ]);
    assert.equal(state._textures.uEnvironmentTex, reflection);
    assert.equal(state._textures.uReflectionTex, reflection);

    material.dispose();
    probe.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('switches environment, spherical, and planar sources without recompiling', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const environmentProbe = new ReflectionProbe('environment', 1, scene);
    const sphereProbe = new ReflectionProbe('sphere', 1, scene);
    const planar = RawTexture.CreateRGBATexture(
      new Uint8Array(8 * 4 * 4),
      8,
      4,
      scene,
      false,
      false,
    );
    const material = createPainterlyReflectionMaterial(
      scene,
      environmentProbe.cubeTexture,
    );
    const state = bindings(material);

    assert.equal(state._floats.uReflectionMode, 0);
    setPainterlyReflectionSource(material, {
      kind: 'sphere',
      texture: sphereProbe.cubeTexture,
      center: { x: 3, y: 4, z: 5 },
      radius: 12,
    });
    assert.equal(state._floats.uReflectionMode, 1);
    assert.equal(state._textures.uReflectionTex, sphereProbe.cubeTexture);
    assert.equal(
      state._textures.uEnvironmentTex,
      environmentProbe.cubeTexture,
    );
    const probeCenter = state._vectors3.uProbeCenter;
    assert.ok(probeCenter);
    assert.deepEqual([
      probeCenter.x,
      probeCenter.y,
      probeCenter.z,
    ], [3, 4, 5]);
    assert.equal(state._floats.uProbeRadius, 12);

    setPainterlyReflectionSource(material, {
      kind: 'planar',
      texture: planar,
      flipY: false,
    });
    assert.equal(state._floats.uReflectionMode, 2);
    assert.equal(state._textures.uPlanarReflectionTex, planar);
    assert.equal(
      state._textures.uEnvironmentTex,
      environmentProbe.cubeTexture,
    );
    const planarTexelSize = state._vectors2.uPlanarTexelSize;
    assert.ok(planarTexelSize);
    assert.equal(planarTexelSize.x, 1 / 8);
    assert.equal(planarTexelSize.y, 1 / 4);
    assert.equal(state._floats.uPlanarFlipY, 0);

    material.dispose();
    planar.dispose();
    sphereProbe.dispose();
    environmentProbe.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('initializes a spatial source while retaining the legacy cubemap argument as fallback', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const environmentProbe = new ReflectionProbe('environment', 1, scene);
    const sphereProbe = new ReflectionProbe('sphere', 1, scene);
    const material = createPainterlyReflectionMaterial(
      scene,
      environmentProbe.cubeTexture,
      {
        reflectionSource: {
          kind: 'sphere',
          texture: sphereProbe.cubeTexture,
          center: { x: 0, y: 1, z: 2 },
          radius: 9,
        },
      },
    );
    const state = bindings(material);

    assert.equal(state._floats.uReflectionMode, 1);
    assert.equal(state._textures.uReflectionTex, sphereProbe.cubeTexture);
    assert.equal(
      state._textures.uEnvironmentTex,
      environmentProbe.cubeTexture,
    );

    material.dispose();
    sphereProbe.dispose();
    environmentProbe.dispose();
    scene.dispose();
    engine.dispose();
  });
});

describe('painterly reflection shader spatial contract', () => {
  it('uses the inverse-transpose TRS equivalent for non-uniform scale', () => {
    assert.match(
      materialSource,
      /inverseTransposeAxisX\s*=\s*vWorldAxisX\s*\/\s*max\(dot\(vWorldAxisX, vWorldAxisX\)/,
    );
    assert.match(
      materialSource,
      /inverseTransposeAxisY\s*\*\s*localNormal\.y/,
    );
    assert.match(
      materialSource,
      /inverseTransposeAxisZ\s*\*\s*localNormal\.z/,
    );
  });

  it('parallax-corrects every spherical cubemap fetch at the source lookup', () => {
    assert.match(
      materialSource,
      /float discriminant\s*=\s*projected \* projected - constantTerm/,
    );
    assert.match(
      materialSource,
      /vec3 hitFromCenter\s*=\s*fromCenter \+ rd \* distanceToExit/,
    );
    assert.match(
      materialSource,
      /reflectionMode == 1\s*\? sphericalParallaxDirection\(rd\)\s*:\s*rd/,
    );
    assert.match(
      materialSource,
      /samples\[j \* 5 \+ i\] = sampleReflection\(dir\)/,
    );
  });

  it('uses screen-projected planar UVs and texel-aware blur/filter offsets', () => {
    assert.match(
      materialSource,
      /gl_FragCoord\.xy \* uViewportTexelSize/,
    );
    assert.match(
      materialSource,
      /planarPixelOffset \* uPlanarTexelSize/,
    );
    assert.match(
      materialSource,
      /planarSpreadPixels[\s\S]*?uPlanarTexelSize/,
    );
    assert.match(
      materialSource,
      /planarRadiusPixels[\s\S]*?sampleReflectionOffset\([\s\S]*?gridOffset \* planarRadiusPixels/,
    );
  });

  it('participates in Babylon scene clip planes', () => {
    assert.match(materialSource, /#include<clipPlaneVertexDeclaration>/);
    assert.match(materialSource, /#include<clipPlaneVertex>/);
    assert.match(materialSource, /#include<clipPlaneFragmentDeclaration>/);
    assert.match(materialSource, /#include<clipPlaneFragment>/);
    assert.match(materialSource, /useClipPlane: null/);
  });
});
