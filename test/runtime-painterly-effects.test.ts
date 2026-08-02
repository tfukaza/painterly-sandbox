import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  DEFAULT_PAINTERLY_PARAMS,
  type PainterlyParams,
} from '../src/reflection/painterly-material.js';
import { runtimePainterlyEffectPlan } from '../src/generator/runtime-painterly-effects.js';

function params(
  update: Partial<PainterlyParams>,
): PainterlyParams {
  return { ...DEFAULT_PAINTERLY_PARAMS, ...update };
}

describe('runtime painterly object parity', () => {
  it('aggregates visible imported-material effects into one compositor plan', () => {
    const plan = runtimePainterlyEffectPlan(
      [
        params({ finalKuwaharaStrength: 0.3, finalKuwaharaRadiusPixels: 2 }),
        params({
          finalKuwaharaStrength: 0.8,
          finalKuwaharaRadiusPixels: 5,
          regularSpecularBloom: 1,
          specularBloomRadius: 48,
        }),
      ],
      true,
      'final-composite',
    );

    assert.equal(plan.compositeActive, true);
    assert.equal(plan.needsFullSourceColor, true);
    assert.deepEqual(plan.settings, {
      enabled: true,
      finalKuwaharaStrength: 0.8,
      finalKuwaharaRadiusPixels: 5,
      selectiveBloomIntensity: 1,
      selectiveBloomRadiusPixels: 48,
    });
  });

  it('keeps an empty or non-composite scene dormant', () => {
    assert.equal(
      runtimePainterlyEffectPlan([], true, 'final-composite').settings.enabled,
      false,
    );
    assert.equal(
      runtimePainterlyEffectPlan(
        [params({ finalKuwaharaStrength: 1 })],
        false,
        'source-color',
      ).settings.enabled,
      false,
    );
  });

  it('wires imported runtime meshes through lazy probes and cleanup', () => {
    const scene = readFileSync('src/generator/scene.ts', 'utf8');
    assert.match(scene, /runtimePainterlyObjects = new Map/);
    assert.match(scene, /new ReflectionProbe\([\s\S]*?256,[\s\S]*?probe\.attachToMesh\(anchor\)/);
    assert.match(scene, /encodeSceneObjectIds\([\s\S]*?effectObjectIds/);
    assert.match(scene, /resources\.meshes\.set\(meshPlan\.mesh, bundle\)/);
    assert.match(scene, /registerMesh\([\s\S]*?bundle\.auxiliary[\s\S]*?bundle\.bloomSource/);
    assert.match(scene, /removeObject\(objectId\)[\s\S]*?resources\.probe\.dispose\(\)/);
  });
});
