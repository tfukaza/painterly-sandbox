import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import {
  BLADE_BRDF_PATCHES,
  BladeLightingPlugin,
  verifyBladeBrdfPatches,
} from '../src/generator/blade-lighting-plugin.js';

// BladeLightingPlugin rewrites Babylon's expanded PBR BRDF with regexes that
// match internal identifiers -- smithVisibility_GGXCorrelated, preLightingInfo,
// geometricRoughnessFactor -- in whitespace-stripped source. Babylon applies a
// non-matching pattern by doing nothing at all: the shader still compiles and
// foliage quietly falls back to stock GGX.
//
// This test compiles a real blade material and inspects the shader Babylon
// actually produced, so a @babylonjs/core upgrade that reformats one of those
// lines fails here instead of shipping wrong lighting. It is deliberately not
// the same check as the source-text assertions in painterly-sandbox.test.ts,
// which only confirm our own replacement strings still exist in our own file
// and therefore cannot detect drift on Babylon's side.
describe('blade BRDF patches', () => {
  it('every patch lands in the compiled PBR fragment shader', async () => {
    const engine = new NullEngine({
      renderWidth: 256,
      renderHeight: 256,
      textureSize: 128,
      deterministicLockstep: false,
      lockstepMaxSteps: 1,
    });
    const scene = new Scene(engine);
    new DirectionalLight('sun', new Vector3(-0.4, -0.8, -0.3), scene);
    const mesh = CreateBox('blade', { size: 1 }, scene);
    const material = new PBRMaterial('blade-material', scene);
    material.twoSidedLighting = true;
    mesh.material = material;

    const interactionTrail = RawTexture.CreateRTexture(
      new Uint8Array(4),
      2,
      2,
      scene,
      false,
      false,
    );
    new BladeLightingPlugin(material, 0.08, 0.6, 0.25, interactionTrail);

    // onEffectCreatedObservable fires before _processShaderCodeAsync has filled
    // in the source, so capture the effect there but only read it once
    // forceCompilationAsync reports the material ready.
    let created: { fragmentSourceCode: string } | null = null;
    material.onEffectCreatedObservable.addOnce(({ effect }) => {
      created = effect;
    });
    await material.forceCompilationAsync(mesh);

    assert.ok(created, 'expected the blade material to create an effect');
    const source = (created as { fragmentSourceCode: string }).fragmentSourceCode;
    assert.ok(source.length > 0, 'expected a compiled fragment shader to inspect');

    assert.deepEqual(
      verifyBladeBrdfPatches(source),
      [],
      'a BRDF patch stopped matching Babylon PBR source; foliage lighting has silently reverted',
    );

    scene.dispose();
    engine.dispose();
  });

  it('reports a patch whose replacement is absent from the shader', () => {
    const verifiable = BLADE_BRDF_PATCHES.filter((patch) => patch.sentinel !== null);
    assert.ok(verifiable.length > 0);

    // An empty shader has none of the sentinels, so every verifiable patch plus
    // the declarations anchor must be reported. This proves the guard can fail.
    assert.equal(verifyBladeBrdfPatches('').length, verifiable.length + 1);
  });
});
