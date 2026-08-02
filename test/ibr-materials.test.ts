import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
import { Scene } from '@babylonjs/core/scene.js';
import { compileMaterialGraph, createMaterialGraph } from '../src/materials/graph.js';
import {
  IBR_SURFACE_DESCRIPTORS,
  createIbrMaterialDefinition,
} from '../src/materials/ibr/presets.js';
import { IBR_SURFACE_KINDS, isIbrSurfaceKind } from '../src/materials/ibr/types.js';
import { createPainterlyReflectionMaterial } from '../src/reflection/painterly-material.js';

describe('IBR material family', () => {
  it('round-trips every built-in surface through the material graph', () => {
    for (const kind of IBR_SURFACE_KINDS) {
      const definition = createIbrMaterialDefinition(kind);
      const compiled = compileMaterialGraph(definition.name, createMaterialGraph(definition));
      assert.equal(compiled.definition.kind, kind);
      assert.equal(IBR_SURFACE_DESCRIPTORS[kind].kind, kind);
    }
  });

  it('keeps terrain-only IBR Grass outside the object material registry', () => {
    assert.equal(isIbrSurfaceKind('ibr-grass'), false);
    assert.equal(IBR_SURFACE_KINDS.includes('ibr-grass' as never), false);
  });

  it('derives Diffuse, Specular, Glossy, and Glass from one composite shader', () => {
    const source = fs.readFileSync('src/reflection/painterly-material.ts', 'utf8');
    assert.match(source, /surface === 'ibr-diffuse'[\s\S]*?\['IBR_DIFFUSE'\]/);
    assert.match(source, /surface === 'ibr-specular'[\s\S]*?\['IBR_SPECULAR'\]/);
    assert.match(source, /\['IBR_DIFFUSE', 'IBR_SPECULAR'\]/);
    assert.match(source, /surface === 'ibr-glass'[\s\S]*?\['IBR_SPECULAR', 'IBR_TRANSMISSION'\]/);
    assert.match(source, /#ifdef IBR_DIFFUSE[\s\S]*?result = litColor/);
    assert.match(source, /#ifdef IBR_SPECULAR[\s\S]*?result \+= regularSpecular/);
  });

  it('configures IBR Glass as transparent premultiplied beauty shading', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const probe = new ReflectionProbe('ibr-glass-probe', 1, scene);
    const material = createPainterlyReflectionMaterial(scene, probe.cubeTexture, {
      surface: 'ibr-glass',
    });
    assert.equal(material.needAlphaBlending(), true);
    assert.equal(material.disableDepthWrite, true);
    assert.equal(material.backFaceCulling, false);
    material.dispose();
    probe.dispose();
    scene.dispose();
    engine.dispose();
  });
});
