import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import {
  EDITOR_CAMERA_MAX_RADIUS,
  EDITOR_CAMERA_MIN_FAR_CLIP,
  EDITOR_CAMERA_VERTICAL_FOV,
  arcRotateOffset,
  cameraClipRangeForRadius,
  cameraBoundsAreValid,
  createEmptyCameraBounds,
  expandSceneObjectSelection,
  extendCameraBounds,
  fitCameraBounds,
  flySpeedForRadius,
  normalizedFlyDirection,
} from '../src/generator/camera-navigation.js';
import { createDefaultProject } from '../src/project/default-project.js';
import { BUILTIN_SCENE_OBJECT_IDS, runtimeId } from '../src/project/ids.js';
import { groupSceneObjects } from '../src/project/scene-operations.js';

describe('camera navigation math', () => {
  it('keeps a wide editor view and expands clipping distance with zoom', () => {
    assert.equal(EDITOR_CAMERA_VERTICAL_FOV, Math.PI / 3);
    assert.equal(EDITOR_CAMERA_MAX_RADIUS, 8192);
    assert.deepEqual(cameraClipRangeForRadius(210), {
      near: 0.1,
      far: EDITOR_CAMERA_MIN_FAR_CLIP,
    });
    assert.deepEqual(cameraClipRangeForRadius(EDITOR_CAMERA_MAX_RADIUS), {
      near: 0.8192,
      far: 32_768,
    });
    assert.deepEqual(cameraClipRangeForRadius(Number.NaN), {
      near: 0.1,
      far: EDITOR_CAMERA_MIN_FAR_CLIP,
    });
  });

  it('unions world bounds and rejects an empty result', () => {
    const bounds = createEmptyCameraBounds();
    assert.equal(cameraBoundsAreValid(bounds), false);
    extendCameraBounds(
      bounds,
      new Vector3(-3, -1, 2),
      new Vector3(4, 5, 8),
    );
    extendCameraBounds(
      bounds,
      new Vector3(-7, 2, -9),
      new Vector3(2, 6, 3),
    );
    assert.equal(cameraBoundsAreValid(bounds), true);
    assert.deepEqual(bounds.minimum.asArray(), [-7, -1, -9]);
    assert.deepEqual(bounds.maximum.asArray(), [4, 6, 8]);
  });

  it('fits bounds to the limiting viewport fov with padding and radius clamps', () => {
    const bounds = {
      minimum: new Vector3(-10, -4, -2),
      maximum: new Vector3(10, 6, 8),
    };
    const wide = fitCameraBounds(bounds, {
      aspect: 16 / 9,
      verticalFov: Math.PI / 2,
      minimumRadius: 2,
      maximumRadius: 520,
    });
    const narrow = fitCameraBounds(bounds, {
      aspect: 0.5,
      verticalFov: Math.PI / 2,
      minimumRadius: 2,
      maximumRadius: 520,
    });
    assert.ok(wide);
    assert.ok(narrow);
    assert.deepEqual(wide.target.asArray(), [0, 1, 3]);
    assert.ok(narrow.radius > wide.radius);

    const clamped = fitCameraBounds(bounds, {
      aspect: 1,
      verticalFov: 0.1,
      minimumRadius: 8,
      maximumRadius: 12,
    });
    assert.equal(clamped?.radius, 12);
    assert.equal(fitCameraBounds(createEmptyCameraBounds(), {
      aspect: 1,
      verticalFov: 1,
      minimumRadius: 8,
      maximumRadius: 520,
    }), null);
  });

  it('recursively expands selected groups without duplicating descendants', () => {
    const scene = createDefaultProject().scene;
    const groupId = runtimeId('object', 'camera-test-group');
    const grouped = groupSceneObjects(
      scene,
      [BUILTIN_SCENE_OBJECT_IDS.defaultCube],
      () => groupId,
    );
    assert.equal(grouped.changed, true);
    const expanded = expandSceneObjectSelection(scene, [groupId, groupId]);
    assert.deepEqual(
      new Set(expanded),
      new Set([groupId, BUILTIN_SCENE_OBJECT_IDS.defaultCube]),
    );
  });

  it('normalizes diagonal fly input and scales speed with framing radius', () => {
    const direction = normalizedFlyDirection(
      new Vector3(0, 0, 1),
      new Vector3(1, 0, 0),
      new Vector3(0, 1, 0),
      { forward: 1, right: 1, vertical: 0 },
    );
    assert.ok(Math.abs(direction.length() - 1) < 1e-9);
    assert.ok(Math.abs(direction.x - Math.SQRT1_2) < 1e-9);
    assert.ok(Math.abs(direction.z - Math.SQRT1_2) < 1e-9);
    assert.deepEqual(
      normalizedFlyDirection(
        Vector3.Zero(),
        Vector3.Zero(),
        Vector3.Zero(),
        { forward: 0, right: 0, vertical: 0 },
      ).asArray(),
      [0, 0, 0],
    );
    assert.equal(flySpeedForRadius(1), 4);
    assert.equal(flySpeedForRadius(100), 40);
    assert.equal(flySpeedForRadius(1000), 100);
  });

  it('derives the ArcRotate eye offset used to keep fly-look position fixed', () => {
    const offset = arcRotateOffset(-Math.PI / 2, Math.PI / 2, 10);
    assert.ok(Math.abs(offset.x) < 1e-9);
    assert.ok(Math.abs(offset.y) < 1e-9);
    assert.ok(Math.abs(offset.z + 10) < 1e-9);
  });
});
