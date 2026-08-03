import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCALE_PLANE_HANDLE_DESCRIPTORS } from '../src/generator/scale-plane-gizmos.js';

describe('scale plane gizmos', () => {
  it('covers every pair of object-local axes exactly once', () => {
    assert.deepEqual(
      SCALE_PLANE_HANDLE_DESCRIPTORS.map(({ id, axes }) => [id, ...axes]),
      [
        ['xy', 0, 1],
        ['xz', 0, 2],
        ['yz', 1, 2],
      ],
    );
  });

  it('changes only the two axes represented by each plane', () => {
    for (const descriptor of SCALE_PLANE_HANDLE_DESCRIPTORS) {
      const activeAxes = descriptor.dragAxis
        .map((value, axis) => value === 0 ? null : axis)
        .filter((axis): axis is number => axis !== null);
      assert.deepEqual(activeAxes, [...descriptor.axes]);
    }
  });
});
