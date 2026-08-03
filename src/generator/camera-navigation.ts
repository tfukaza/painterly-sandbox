import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { SceneObjectId } from '../project/ids.js';
import type { ProjectSceneV1 } from '../project/types.js';

export interface CameraBounds {
  minimum: Vector3;
  maximum: Vector3;
}

export interface CameraFrameFit {
  target: Vector3;
  radius: number;
}

export interface CameraFrameFitOptions {
  aspect: number;
  verticalFov: number;
  minimumRadius: number;
  maximumRadius: number;
  paddingScale?: number;
}

export interface FlyMovementInput {
  forward: number;
  right: number;
  vertical: number;
}

export interface GameEngineCameraNavigationOptions {
  isLocked?: () => boolean;
  onManualInput?: () => void;
}

const FLY_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);
const RMB_CONSUMED_KEYS = new Set([...FLY_KEYS, 'KeyR']);
const WORLD_UP = new Vector3(0, 1, 0);
const FLY_LOOK_SENSITIVITY = 0.003;

export const EDITOR_CAMERA_VERTICAL_FOV = Math.PI / 3;
export const EDITOR_CAMERA_MAX_RADIUS = 8192;
export const EDITOR_CAMERA_MIN_FAR_CLIP = 4096;

export interface CameraClipRange {
  near: number;
  far: number;
}

/**
 * Keep distant scenes visible while retaining useful depth precision during
 * ordinary close-up editing. The near plane grows only after zooming far out,
 * where sub-unit camera proximity is no longer observable.
 */
export function cameraClipRangeForRadius(radius: number): CameraClipRange {
  const safeRadius = Number.isFinite(radius) ? Math.abs(radius) : 0;
  return {
    near: Math.max(0.1, Math.min(1, safeRadius / 10_000)),
    far: Math.max(EDITOR_CAMERA_MIN_FAR_CLIP, safeRadius * 4),
  };
}

export function createEmptyCameraBounds(): CameraBounds {
  return {
    minimum: new Vector3(
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    ),
    maximum: new Vector3(
      Number.NEGATIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ),
  };
}

export function extendCameraBounds(
  bounds: CameraBounds,
  minimum: Vector3,
  maximum: Vector3,
): CameraBounds {
  bounds.minimum.minimizeInPlace(minimum);
  bounds.maximum.maximizeInPlace(maximum);
  return bounds;
}

export function cameraBoundsAreValid(bounds: CameraBounds): boolean {
  return [
    bounds.minimum.x,
    bounds.minimum.y,
    bounds.minimum.z,
    bounds.maximum.x,
    bounds.maximum.y,
    bounds.maximum.z,
  ].every(Number.isFinite) &&
    bounds.maximum.x >= bounds.minimum.x &&
    bounds.maximum.y >= bounds.minimum.y &&
    bounds.maximum.z >= bounds.minimum.z;
}

export function fitCameraBounds(
  bounds: CameraBounds,
  options: CameraFrameFitOptions,
): CameraFrameFit | null {
  if (!cameraBoundsAreValid(bounds)) return null;
  const target = bounds.minimum.add(bounds.maximum).scale(0.5);
  const halfExtents = bounds.maximum.subtract(bounds.minimum).scale(0.5);
  const sphereRadius = Math.max(0.5, halfExtents.length());
  const verticalHalfFov = Math.max(0.01, options.verticalFov * 0.5);
  const horizontalHalfFov = Math.atan(
    Math.tan(verticalHalfFov) * Math.max(0.01, options.aspect),
  );
  const limitingHalfFov = Math.max(
    0.01,
    Math.min(verticalHalfFov, horizontalHalfFov),
  );
  const paddingScale = Math.max(1, options.paddingScale ?? 1.15);
  const radius = Math.max(
    options.minimumRadius,
    Math.min(
      options.maximumRadius,
      sphereRadius / Math.sin(limitingHalfFov) * paddingScale,
    ),
  );
  return { target, radius };
}

export function expandSceneObjectSelection(
  scene: ProjectSceneV1,
  objectIds: readonly SceneObjectId[],
): SceneObjectId[] {
  const expanded = new Set<SceneObjectId>();
  const visit = (objectId: SceneObjectId): void => {
    if (expanded.has(objectId)) return;
    const object = scene.objects[objectId];
    if (!object) return;
    expanded.add(objectId);
    if (object.source.kind !== 'group') return;
    for (const child of Object.values(scene.objects)) {
      if (child.parentId === objectId) visit(child.id);
    }
  };
  for (const objectId of objectIds) visit(objectId);
  return [...expanded];
}

export function flySpeedForRadius(radius: number): number {
  return Math.max(4, Math.min(100, Math.abs(radius) * 0.4));
}

export function normalizedFlyDirection(
  forward: Vector3,
  right: Vector3,
  up: Vector3,
  input: FlyMovementInput,
): Vector3 {
  const direction = forward.scale(input.forward)
    .addInPlace(right.scale(input.right))
    .addInPlace(up.scale(input.vertical));
  return direction.lengthSquared() > 1e-12 ? direction.normalize() : Vector3.Zero();
}

export function arcRotateOffset(
  alpha: number,
  beta: number,
  radius: number,
): Vector3 {
  const sinBeta = Math.sin(beta);
  return new Vector3(
    radius * Math.cos(alpha) * sinBeta,
    radius * Math.cos(beta),
    radius * Math.sin(alpha) * sinBeta,
  );
}

/**
 * Browser-friendly game-engine navigation layered over the renderer's existing
 * ArcRotateCamera. It owns only ephemeral input state; authored camera views
 * remain caller-owned project data.
 */
export class GameEngineCameraNavigation {
  private readonly abort = new AbortController();
  private readonly flyKeys = new Set<string>();
  private flyPointerId: number | null = null;
  private flyBoost = false;
  private locked = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: ArcRotateCamera,
    private readonly options: GameEngineCameraNavigationOptions = {},
  ) {
    this.configureCameraInputs();
    const signal = this.abort.signal;
    canvas.addEventListener('pointerdown', this.onPointerDown, {
      capture: true,
      signal,
    });
    canvas.addEventListener('pointermove', this.onPointerMove, { signal });
    canvas.addEventListener('pointerup', this.onPointerUp, { signal });
    canvas.addEventListener('pointercancel', this.onPointerUp, { signal });
    canvas.addEventListener('wheel', this.onWheel, {
      capture: true,
      passive: true,
      signal,
    });
    canvas.addEventListener('contextmenu', this.onContextMenu, { signal });
    window.addEventListener('keydown', this.onKeyDown, {
      capture: true,
      signal,
    });
    window.addEventListener('keyup', this.onKeyUp, {
      capture: true,
      signal,
    });
    window.addEventListener('blur', this.onWindowBlur, { signal });
  }

  private configureCameraInputs(): void {
    const input = this.camera.movement.input;
    // Keep Babylon's wheel/touch mappings. Pointer and keyboard bindings are
    // deliberately declared here so editor tools and fly navigation have one
    // unambiguous precedence order.
    input.inputMap = input.inputMap.filter(
      (entry) => entry.source !== 'pointer' && entry.source !== 'keyboard',
    );
    input.addEntry({
      source: 'pointer',
      button: 0,
      modifiers: { shift: true },
      interaction: 'pan',
    });
    input.addEntry({ source: 'pointer', button: 1, interaction: 'pan' });
    input.addEntry({ source: 'pointer', button: 0, interaction: 'rotate' });
    this.camera.zoomToMouseLocation = true;
  }

  private navigationLocked(): boolean {
    return this.locked || Boolean(this.options.isLocked?.());
  }

  private beginManualInput(): void {
    this.options.onManualInput?.();
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (this.navigationLocked() || ![0, 1, 2].includes(event.button)) return;
    this.canvas.focus({ preventScroll: true });
    this.beginManualInput();
    if (event.button === 1) event.preventDefault();
    if (event.button !== 2) return;
    event.preventDefault();
    this.flyPointerId = event.pointerId;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.dataset.cameraNavigation = 'fly';
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (
      this.navigationLocked() ||
      this.flyPointerId === null ||
      event.pointerId !== this.flyPointerId
    ) return;
    const position = this.camera.position.clone();
    const alpha = this.camera.alpha - event.movementX * FLY_LOOK_SENSITIVITY;
    const minimumBeta = this.camera.lowerBetaLimit ?? 0.01;
    const maximumBeta = this.camera.upperBetaLimit ?? Math.PI - 0.01;
    const beta = Math.max(
      minimumBeta,
      Math.min(maximumBeta, this.camera.beta - event.movementY * FLY_LOOK_SENSITIVITY),
    );
    const target = position.subtract(
      arcRotateOffset(alpha, beta, this.camera.radius),
    );
    this.camera.alpha = alpha;
    this.camera.beta = beta;
    this.camera.setTarget(target, false, true, true);
    event.preventDefault();
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.flyPointerId) return;
    this.finishFlyNavigation();
  };

  private onWheel = (): void => {
    if (!this.navigationLocked()) this.beginManualInput();
  };

  private onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (
      this.navigationLocked() ||
      this.flyPointerId === null ||
      !RMB_CONSUMED_KEYS.has(event.code)
    ) return;
    if (FLY_KEYS.has(event.code)) this.flyKeys.add(event.code);
    this.flyBoost = event.shiftKey;
    this.beginManualInput();
    event.preventDefault();
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.flyKeys.delete(event.code);
    this.flyBoost = event.shiftKey;
  };

  private onWindowBlur = (): void => {
    this.finishFlyNavigation();
  };

  private finishFlyNavigation(): void {
    const pointerId = this.flyPointerId;
    this.flyPointerId = null;
    this.flyKeys.clear();
    this.flyBoost = false;
    delete this.canvas.dataset.cameraNavigation;
    if (pointerId !== null && this.canvas.hasPointerCapture(pointerId)) {
      this.canvas.releasePointerCapture(pointerId);
    }
  }

  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) this.finishFlyNavigation();
  }

  advance(deltaSeconds: number): void {
    if (this.navigationLocked() || this.flyPointerId === null || !this.flyKeys.size) return;
    const forwardAxis = Number(this.flyKeys.has('KeyW')) - Number(this.flyKeys.has('KeyS'));
    const rightAxis = Number(this.flyKeys.has('KeyD')) - Number(this.flyKeys.has('KeyA'));
    const verticalAxis = Number(this.flyKeys.has('KeyE')) - Number(this.flyKeys.has('KeyQ'));
    const forward = this.camera.getForwardRay(1).direction.normalize();
    let right = Vector3.Cross(WORLD_UP, forward);
    if (right.lengthSquared() <= 1e-12) right = new Vector3(1, 0, 0);
    else right.normalize();
    const direction = normalizedFlyDirection(
      forward,
      right,
      WORLD_UP,
      { forward: forwardAxis, right: rightAxis, vertical: verticalAxis },
    );
    if (direction.lengthSquared() <= 1e-12) return;
    const speed = flySpeedForRadius(this.camera.radius) * (this.flyBoost ? 3 : 1);
    const distance = speed * Math.max(0, Math.min(0.05, deltaSeconds));
    const target = this.camera.getTarget().add(direction.scale(distance));
    this.camera.setTarget(target, false, true, true);
  }

  dispose(): void {
    this.finishFlyNavigation();
    this.abort.abort();
  }
}
