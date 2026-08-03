import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { computeOutputTransferables, executeComputeTask } from '../src/compute/tasks.js';
import { MAX_GRASS_BLADE_WORLD_HEIGHT } from '../src/generator/config.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';

describe('compute worker tasks', () => {
  it('bakes deterministic transferable texture data without renderer state', () => {
    const first = executeComputeTask('texture:ground-color', {
      resolution: 8,
      worldSize: 16,
      expression: { kind: 'constant', color: '#336699' },
    });
    const second = executeComputeTask('texture:ground-color', {
      resolution: 8,
      worldSize: 16,
      expression: { kind: 'constant', color: '#336699' },
    });
    assert.equal(first.byteLength, 8 * 8 * 4);
    assert.deepEqual(first, second);
  });

  it('bakes normal and scalar fields through serializable expressions', () => {
    const normal = executeComputeTask('texture:ground-normal', {
      resolution: 8,
      worldSize: 16,
      normal: { strength: 2, field: { kind: 'constant', value: 0.5 } },
    });
    const field = executeComputeTask('texture:field', {
      resolution: 8,
      worldSize: 16,
      expression: { kind: 'constant', value: 0.25 },
    });
    assert.equal(normal.byteLength, 8 * 8 * 4);
    assert.equal(field[0], 64);
  });

  it('builds deterministic transferable blade attributes', () => {
    const { compiled } = compileGraph(createDefaultGraph(), createDefaultEnvironment());
    const layer = structuredClone(compiled.layers.find((candidate) => candidate.kind === 'blades')!);
    layer.params.density = 1;
    const input = {
      layer,
      fieldSize: 4,
      terrain: null,
      paintMask: null,
      fieldOrigin: [0, 0] as const,
      groundNormal: compiled.groundNormal,
      lighting: compiled.lighting,
      illustration: compiled.illustration,
      specimen: false,
    };
    const first = executeComputeTask('scatter:blades', input);
    const second = executeComputeTask('scatter:blades', input);
    assert.equal(first.candidateCount, 16);
    assert.deepEqual(first.matrices, second.matrices);
    assert.equal(computeOutputTransferables(first).length, 6);
    const scale = new Vector3();
    for (let index = 0; index < first.accepted; index++) {
      Matrix.FromArray(first.matrices, index * 16).decompose(scale);
      assert.ok(
        layer.models[0]!.params.height * scale.y <= MAX_GRASS_BLADE_WORLD_HEIGHT + 1e-6,
        'blade growth must remain proportionate to one-unit starter primitives',
      );
    }
  });
});
