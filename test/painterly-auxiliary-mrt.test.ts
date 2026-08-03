import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  OBJECT_ID_CHANNEL_MAX,
  assignSceneObjectIdBytes,
  encodeSceneObjectIds,
} from '../src/generator/showcase-object-id.js';
import { runtimeId, type SceneObjectId } from '../src/project/ids.js';
import {
  SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
  SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
  SHOWCASE_EFFECTS_SOURCE_GLSL,
} from '../src/generator/showcase-effects-shaders.js';

const materialSource = fs.readFileSync(
  'src/reflection/painterly-material.ts',
  'utf8',
);

function sourceBetween(startMarker: string, endMarker: string): string {
  const start = materialSource.indexOf(startMarker);
  const end = materialSource.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0, `missing source marker: ${startMarker}`);
  assert.ok(end > start, `missing source marker: ${endMarker}`);
  return materialSource.slice(start, end);
}

describe('painterly auxiliary MRT contract', () => {
  it('declares and writes exactly five MRT attachments', () => {
    const attachmentIndices = [
      ...SHOWCASE_EFFECTS_SOURCE_GLSL.matchAll(/gl_FragData\[(\d+)]/g),
    ].map((match) => Number(match[1]));
    assert.deepEqual(
      [...new Set(attachmentIndices)].sort((left, right) => left - right),
      [0, 1, 2, 3, 4],
    );
    assert.match(
      materialSource,
      /auxiliaryMode === 'full'[\s\S]*?\['PAINTERLY_AUXILIARY']/,
    );
    assert.match(
      SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL,
      /layout\(location=0\) out highp vec4 glFragData\[5\]/,
    );
    assert.match(
      materialSource,
      /#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE\s*\$\{SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL\}\s*#elif defined\(PAINTERLY_AUXILIARY\)\s*\$\{SHOWCASE_EFFECTS_SOURCE_DECLARATION_GLSL\}\s*#endif/,
    );
  });

  it('offers a compact two-attachment bloom source while preserving the full legacy option', () => {
    assert.match(
      materialSource,
      /export type PainterlyAuxiliaryMode = 'full' \| 'bloom-source';/,
    );
    assert.match(
      materialSource,
      /options\.auxiliaryMode \?\? \(options\.auxiliary \? 'full' : null\)/,
    );
    assert.match(
      materialSource,
      /auxiliaryMode === 'bloom-source'[\s\S]*?\['PAINTERLY_AUXILIARY', 'PAINTERLY_AUXILIARY_BLOOM_SOURCE']/,
    );
    assert.match(
      SHOWCASE_EFFECTS_BLOOM_SOURCE_DECLARATION_GLSL,
      /layout\(location=0\) out highp vec4 glFragData\[2\]/,
    );
    const compactAttachmentIndices = [
      ...SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL.matchAll(
        /gl_FragData\[(\d+)]/g,
      ),
    ].map((match) => Number(match[1]));
    assert.deepEqual(
      [...new Set(compactAttachmentIndices)].sort(
        (left, right) => left - right,
      ),
      [0, 1],
    );
    assert.match(
      SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
      /gl_FragData\[0]\s*=\s*vec4\([\s\S]*?selectiveBloomEmission[\s\S]*?weightedObjectId/,
    );
    assert.match(
      SHOWCASE_EFFECTS_BLOOM_SOURCE_GLSL,
      /gl_FragData\[1]\s*=\s*vec4\([\s\S]*?positiveViewDepth[\s\S]*?safeCoverage/,
    );
  });

  it('keeps color, emission, coverage, view depth, and object id in separate targets', () => {
    assert.match(
      materialSource,
      /selectiveBloomEmission\s*=\s*vec3\(0\.0\)/,
    );
    assert.match(
      materialSource,
      /vec3 painterlySelectiveBloomEmission\([\s\S]*?return regularSpecular \* uRegularSpecularBloom[\s\S]*?exaggeratedSpecular \* uExaggeratedSpecularBloom/,
    );
    assert.match(
      materialSource,
      /showcaseWriteEffectsSource\(\s*painterlyColor\.rgb,\s*selectiveBloomEmission,\s*painterlyColor\.a,\s*vViewDepth,\s*uObjectId\s*\)/,
    );
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[0]\s*=\s*vec4\(max\(finalColor/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[1]\s*=\s*vec4\(max\(selectiveBloomEmission/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[2]\s*=\s*vec4\(safeCoverage/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[3]\s*=\s*vec4\(max\(positiveViewDepth/);
    assert.match(SHOWCASE_EFFECTS_SOURCE_GLSL, /gl_FragData\[4]\s*=\s*vec4\(clamp\(normalizedObjectId/);
  });

  it('keeps bloom-source emission and metadata without running full shading', () => {
    const bloomShader = sourceBetween(
      'vec3 shadePainterlyBloomSource()',
      'vec4 shadePainterly(out vec3 selectiveBloomEmission)',
    );
    assert.match(bloomShader, /painterlySurfaceFrame\(N, V, edgeMask\)/);
    assert.match(
      bloomShader,
      /painterlySpecularLayers\([\s\S]*?regularSpecular,[\s\S]*?exaggeratedSpecular/,
    );
    assert.match(
      bloomShader,
      /return painterlySelectiveBloomEmission\([\s\S]*?regularSpecular,[\s\S]*?exaggeratedSpecular/,
    );
    assert.doesNotMatch(
      bloomShader,
      /kuwaharaReflection|kuwaharaLighting|sampleReflection|surfaceBaseColor|diffuseComposite/,
    );

    const bloomMain = sourceBetween(
      '#ifdef PAINTERLY_AUXILIARY_BLOOM_SOURCE',
      '#else\n  vec3 selectiveBloomEmission;',
    );
    assert.match(bloomMain, /shadePainterlyBloomSource\(\)/);
    assert.match(
      bloomMain,
      /showcaseWriteBloomSource\(\s*selectiveBloomEmission,[\s\S]*?vViewDepth,\s*uObjectId\s*\)/,
    );
  });

  it('derives positive view depth after applying each ordinary or thin-instance world transform', () => {
    assert.match(materialSource, /#include<instancesVertex>/);
    assert.match(materialSource, /vec4 worldPos\s*=\s*finalWorld\s*\*\s*vec4\(position,\s*1\.0\)/);
    assert.match(
      materialSource,
      /vViewDepth\s*=\s*abs\(\(view\s*\*\s*worldPos\)\.z\)/,
    );
    assert.doesNotMatch(materialSource, /vSceneDepth|uDepthValues/);
  });

  it('never encodes depth into auxiliary alpha', () => {
    assert.doesNotMatch(materialSource, /uEncodeDepthInAlpha/);
    assert.match(
      SHOWCASE_EFFECTS_SOURCE_GLSL,
      /gl_FragData\[3]\s*=\s*vec4\(max\(positiveViewDepth,\s*0\.0\)\s*\*\s*safeCoverage,\s*0\.0,\s*0\.0,\s*0\.0\)/,
    );
  });

  it('writes the WebGL2 beauty output only from main', () => {
    const shadeStart = materialSource.indexOf(
      'vec4 shadePainterly(out vec3 selectiveBloomEmission)',
    );
    const mainStart = materialSource.indexOf('void main() {', shadeStart);
    assert.ok(shadeStart >= 0);
    assert.ok(mainStart > shadeStart);
    assert.doesNotMatch(
      materialSource.slice(shadeStart, mainStart),
      /gl_FragColor/,
    );
    assert.match(
      materialSource.slice(mainStart),
      /#else\s*gl_FragColor = painterlyColor/,
    );
  });

  it('shares one optional UV base-color path between beauty and auxiliary variants', () => {
    assert.match(materialSource, /attribute vec2 uv;/);
    assert.match(materialSource, /uniform sampler2D uBaseColorTex;/);
    assert.match(materialSource, /uniform vec2 uUvScale;/);
    assert.match(
      materialSource,
      /vec3 surfaceBaseColor\(\)\s*{[\s\S]*?uBaseColorTextureEnabled < 0\.5[\s\S]*?return uBaseColor;[\s\S]*?mappedUv[\s\S]*?texture\(uBaseColorTex,\s*mappedUv\)\.rgb/,
    );
    assert.match(
      materialSource,
      /return baseColor \* diffuseLight;/,
    );
    assert.match(
      materialSource,
      /baseColorTexture\?: BaseTexture \| null;/,
    );
    assert.match(
      materialSource,
      /setPainterlyBaseColorTexture\(material,\s*options\.baseColorTexture \?\? null\)/,
    );
    assert.match(
      materialSource,
      /samplers:\s*\[\s*'uReflectionTex',\s*'uEnvironmentTex',\s*'uPlanarReflectionTex',\s*'uBaseColorTex',\s*\]/,
    );
  });

  it('samples base color once outside the lighting Kuwahara loop', () => {
    const lightingFilter = sourceBetween(
      'vec3 kuwaharaLighting(',
      '// Keep the fragment-output write in main().',
    );
    assert.match(
      lightingFilter,
      /vec3 rd,\s*vec3 V,\s*vec3 baseColor,\s*out vec3 centerSample/,
    );
    assert.match(
      lightingFilter,
      /samples\[j \* 5 \+ i] = diffuseComposite\(n, baseColor\)/,
    );
    assert.doesNotMatch(lightingFilter, /surfaceBaseColor\(\)/);
    assert.match(
      materialSource,
      /vec3 baseColor = surfaceBaseColor\(\);[\s\S]*?kuwaharaLighting\(R, V, baseColor, centerLight\)/,
    );
  });

  it('reuses the base highlight for regular and exaggerated specular', () => {
    const exaggerated = sourceBetween(
      'vec3 exaggeratedSpecularGain(',
      'void painterlySpecularLayers(',
    );
    assert.match(exaggerated, /vec3 regularSpecularBase/);
    assert.match(exaggerated, /steered - regularSpecularBase/);
    assert.doesNotMatch(exaggerated, /specularOverlay\(n, V\)/);

    const layers = sourceBetween(
      'void painterlySpecularLayers(',
      'vec3 painterlySelectiveBloomEmission(',
    );
    assert.equal(
      [...layers.matchAll(/specularOverlay\(/g)].length,
      1,
    );
    assert.match(
      layers,
      /exaggeratedSpecularGain\([\s\S]*?regularSpecularBase/,
    );
  });
});

describe('runtime auxiliary object ids', () => {
  it('reserves zero for background and assigns unique byte-roundtrippable ids', () => {
    const ids = [
      runtimeId('object', 'imported-arch'),
      runtimeId('object', 'generated-tree'),
      runtimeId('object', 'editor-cube'),
    ];
    const bytes = assignSceneObjectIdBytes(ids);
    const normalized = encodeSceneObjectIds(ids);

    assert.deepEqual([...bytes.keys()], ids);
    assert.equal(new Set(bytes.values()).size, ids.length);
    for (const objectId of ids) {
      const byte = bytes.get(objectId)!;
      assert.ok(byte >= 1 && byte <= OBJECT_ID_CHANNEL_MAX);
      assert.equal(
        Math.round(normalized.get(objectId)! * OBJECT_ID_CHANNEL_MAX),
        byte,
      );
    }
  });

  it('deterministically resolves hash collisions independently of live-set order', () => {
    const firstByByte = new Map<number, SceneObjectId>();
    let collision: readonly [SceneObjectId, SceneObjectId] | undefined;

    for (let index = 0; index < 1_000 && collision === undefined; index += 1) {
      const objectId = runtimeId('object', `collision-candidate-${index}`);
      const byte = assignSceneObjectIdBytes([objectId]).get(objectId)!;
      const first = firstByByte.get(byte);
      if (first === undefined) {
        firstByByte.set(byte, objectId);
      } else {
        collision = [first, objectId];
      }
    }

    assert.ok(collision, 'expected to discover a collision in 1,000 candidates');
    const forward = assignSceneObjectIdBytes(collision);
    const repeated = assignSceneObjectIdBytes(collision);
    const reversed = assignSceneObjectIdBytes([...collision].reverse());

    assert.deepEqual([...repeated], [...forward]);
    assert.equal(new Set(forward.values()).size, 2);
    assert.equal(forward.get(collision[0]), reversed.get(collision[0]));
    assert.equal(forward.get(collision[1]), reversed.get(collision[1]));
    assert.deepEqual([...reversed.keys()], [...collision].reverse());
  });

  it('normalizes arbitrary IDs to nonzero byte-roundtrippable channel values', () => {
    const ids = [
      runtimeId('object', 'custom-a'),
      runtimeId('object', 'custom-b'),
      runtimeId('object', 'custom-a'),
    ];
    const bytes = assignSceneObjectIdBytes(ids);
    const normalized = encodeSceneObjectIds(ids);

    assert.equal(normalized.size, 2);
    for (const [objectId, value] of normalized) {
      assert.ok(value > 0 && value <= 1);
      assert.equal(
        Math.round(value * OBJECT_ID_CHANNEL_MAX),
        bytes.get(objectId),
      );
    }
  });

  it('rejects live sets that exceed the nonzero 8-bit namespace', () => {
    const ids = Array.from({ length: 256 }, (_, index) =>
      runtimeId('object', `overflow-${index}`),
    );
    assert.throws(
      () => assignSceneObjectIdBytes(ids),
      /at most 255 live objects; received 256/,
    );
  });
});
