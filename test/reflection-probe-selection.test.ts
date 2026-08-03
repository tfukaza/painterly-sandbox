import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_ACTIVE_PLANAR_REFLECTION_SOURCES,
  selectActivePlanarReflectionSourceIds,
  selectReflectionSource,
  sphereParallaxCorrectedDirection,
  transformTrsNormalInverseTranspose,
  type ReflectionSourceCandidate,
  type ReflectionVector3,
} from '../src/reflection/reflection-probe-selection.js';

type SourceId = 'a' | 'b' | 'c' | 'manual' | 'mirror' | 'outside';

const ORIGIN = { x: 0, y: 0, z: 0 } as const;

function sphere(
  id: SourceId,
  overrides: Partial<
    Extract<ReflectionSourceCandidate<SourceId>, { shape: 'sphere' }>
  > = {},
): Extract<ReflectionSourceCandidate<SourceId>, { shape: 'sphere' }> {
  return {
    id,
    shape: 'sphere',
    visible: true,
    center: ORIGIN,
    radius: 10,
    priority: 0,
    ...overrides,
  };
}

function closeVector(
  actual: ReflectionVector3,
  expected: ReflectionVector3,
  epsilon = 1e-9,
): void {
  assert.ok(Math.abs(actual.x - expected.x) <= epsilon);
  assert.ok(Math.abs(actual.y - expected.y) <= epsilon);
  assert.ok(Math.abs(actual.z - expected.z) <= epsilon);
}

describe('reflection source selection', () => {
  it('selects only visible containing spheres by priority, then normalized distance', () => {
    const result = selectReflectionSource<SourceId>({
      objectCenter: { x: 2, y: 0, z: 0 },
      reflectionSourceId: null,
      sources: [
        sphere('a', { priority: 1, center: { x: 2, y: 0, z: 0 } }),
        sphere('outside', { priority: 100, center: { x: 20, y: 0, z: 0 } }),
        sphere('b', { priority: 2, center: { x: -6, y: 0, z: 0 } }),
        sphere('c', { priority: 2, center: { x: 1, y: 0, z: 0 } }),
      ],
    });

    assert.deepEqual(result, {
      kind: 'sphere',
      sourceId: 'c',
      mode: 'automatic',
      normalizedDistance: 0.1,
    });
  });

  it('uses stable source ID as the final automatic tie breaker', () => {
    const result = selectReflectionSource<SourceId>({
      objectCenter: ORIGIN,
      reflectionSourceId: null,
      sources: [sphere('c'), sphere('a'), sphere('b')],
    });

    assert.equal(result.kind, 'sphere');
    if (result.kind === 'sphere') assert.equal(result.sourceId, 'a');
  });

  it('lets a valid manual sphere win even when the object is outside it', () => {
    const result = selectReflectionSource<SourceId>({
      objectCenter: { x: 30, y: 0, z: 0 },
      reflectionSourceId: 'manual',
      sources: [sphere('a', { priority: 100 }), sphere('manual')],
    });

    assert.deepEqual(result, {
      kind: 'sphere',
      sourceId: 'manual',
      mode: 'manual',
      normalizedDistance: 3,
    });
  });

  it('surfaces a visible manual planar source without considering it automatically', () => {
    const sources: ReflectionSourceCandidate<SourceId>[] = [
      { id: 'mirror', shape: 'planar', visible: true },
      sphere('a'),
    ];
    assert.deepEqual(
      selectReflectionSource({
        objectCenter: ORIGIN,
        reflectionSourceId: 'mirror',
        sources,
      }),
      { kind: 'planar', sourceId: 'mirror', mode: 'manual' },
    );
    assert.equal(
      selectReflectionSource({
        objectCenter: ORIGIN,
        reflectionSourceId: null,
        sources,
      }).kind,
      'sphere',
    );
  });

  it('falls back from missing, hidden, and invalid overrides to auto or environment', () => {
    const auto = sphere('a');
    const invalidManual = sphere('manual', { radius: 0 });
    const hiddenPlanar = {
      id: 'mirror',
      shape: 'planar',
      visible: false,
    } as const;

    for (const [reflectionSourceId, sources] of [
      ['manual', [invalidManual, auto]],
      ['mirror', [hiddenPlanar, auto]],
      ['outside', [auto]],
    ] as const) {
      const result = selectReflectionSource<SourceId>({
        objectCenter: ORIGIN,
        reflectionSourceId,
        sources,
      });
      assert.equal(result.kind, 'sphere');
      if (result.kind === 'sphere') assert.equal(result.sourceId, 'a');
    }

    assert.deepEqual(
      selectReflectionSource<SourceId>({
        objectCenter: ORIGIN,
        reflectionSourceId: 'manual',
        sources: [invalidManual],
      }),
      { kind: 'environment', mode: 'fallback' },
    );
  });
});

describe('planar reflection live budget', () => {
  it('ranks eligible sources by priority, projected area, and stable ID', () => {
    const active = selectActivePlanarReflectionSourceIds<SourceId>([
      {
        id: 'c',
        visible: true,
        frontFacing: true,
        visibleConsumerCount: 1,
        priority: 3,
        projectedConsumerArea: 100,
      },
      {
        id: 'a',
        visible: true,
        frontFacing: true,
        visibleConsumerCount: 2,
        priority: 3,
        projectedConsumerArea: 200,
      },
      {
        id: 'b',
        visible: true,
        frontFacing: true,
        visibleConsumerCount: 1,
        priority: 3,
        projectedConsumerArea: 200,
      },
      {
        id: 'manual',
        visible: true,
        frontFacing: true,
        visibleConsumerCount: 1,
        priority: 2,
        projectedConsumerArea: 1_000,
      },
    ]);

    assert.equal(MAX_ACTIVE_PLANAR_REFLECTION_SOURCES, 2);
    assert.deepEqual(active, ['a', 'b']);
  });

  it('rejects hidden, back-facing, consumerless, and invalid-area targets', () => {
    const active = selectActivePlanarReflectionSourceIds<SourceId>([
      {
        id: 'a',
        visible: false,
        frontFacing: true,
        visibleConsumerCount: 1,
        priority: 10,
        projectedConsumerArea: 100,
      },
      {
        id: 'b',
        visible: true,
        frontFacing: false,
        visibleConsumerCount: 1,
        priority: 10,
        projectedConsumerArea: 100,
      },
      {
        id: 'c',
        visible: true,
        frontFacing: true,
        visibleConsumerCount: 0,
        priority: 10,
        projectedConsumerArea: 100,
      },
      {
        id: 'manual',
        visible: true,
        frontFacing: true,
        visibleConsumerCount: 1,
        priority: 10,
        projectedConsumerArea: Number.NaN,
      },
    ]);

    assert.deepEqual(active, []);
  });
});

describe('reflection projection reference math', () => {
  it('corrects an interior reflected ray toward its sphere hit point', () => {
    const corrected = sphereParallaxCorrectedDirection(
      { x: 5, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
      ORIGIN,
      10,
    );
    closeVector(corrected, { x: 0.5, y: 0, z: Math.sqrt(0.75) });
  });

  it('uses the normalized original direction outside an influence sphere', () => {
    closeVector(
      sphereParallaxCorrectedDirection(
        { x: 11, y: 0, z: 0 },
        { x: 0, y: 0, z: 4 },
        ORIGIN,
        10,
      ),
      { x: 0, y: 0, z: 1 },
    );
  });

  it('applies inverse-transpose normal scaling for a non-uniform TRS', () => {
    const transformed = transformTrsNormalInverseTranspose(
      { x: 1, y: 1, z: 0 },
      { x: 2, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 0.5 },
    );
    const inverseLength = 1 / Math.hypot(0.5, 1);
    closeVector(transformed, {
      x: 0.5 * inverseLength,
      y: inverseLength,
      z: 0,
    });

    // The transformed normal stays perpendicular to a transformed tangent.
    const transformedTangent = { x: 2, y: -1, z: 0 };
    assert.ok(
      Math.abs(
        transformed.x * transformedTangent.x +
          transformed.y * transformedTangent.y +
          transformed.z * transformedTangent.z,
      ) <= 1e-9,
    );
  });
});
