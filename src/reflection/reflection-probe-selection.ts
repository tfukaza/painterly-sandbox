/**
 * Renderer-independent reflection-source selection and budget math.
 *
 * The scene runtime owns Babylon resources. These structural inputs keep the
 * policy deterministic and cheap to exercise without constructing a scene.
 */

export interface ReflectionVector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SphereReflectionSourceCandidate<SourceId extends string> {
  readonly id: SourceId;
  readonly shape: 'sphere';
  readonly visible: boolean;
  readonly center: ReflectionVector3;
  readonly radius: number;
  readonly priority: number;
}

export interface PlanarReflectionSourceCandidate<SourceId extends string> {
  readonly id: SourceId;
  readonly shape: 'planar';
  readonly visible: boolean;
}

export type ReflectionSourceCandidate<SourceId extends string> =
  | SphereReflectionSourceCandidate<SourceId>
  | PlanarReflectionSourceCandidate<SourceId>;

export interface ReflectionSourceSelectionInput<SourceId extends string> {
  readonly objectCenter: ReflectionVector3;
  readonly reflectionSourceId: SourceId | null;
  readonly sources: readonly ReflectionSourceCandidate<SourceId>[];
}

export type ReflectionSourceSelection<SourceId extends string> =
  | {
      readonly kind: 'sphere';
      readonly sourceId: SourceId;
      readonly mode: 'manual' | 'automatic';
      /** Center distance divided by probe radius. Manual probes may exceed 1. */
      readonly normalizedDistance: number;
    }
  | {
      readonly kind: 'planar';
      readonly sourceId: SourceId;
      readonly mode: 'manual';
    }
  | {
      readonly kind: 'environment';
      readonly mode: 'fallback';
    };

export interface PlanarReflectionBudgetCandidate<SourceId extends string> {
  readonly id: SourceId;
  readonly visible: boolean;
  readonly frontFacing: boolean;
  readonly visibleConsumerCount: number;
  readonly priority: number;
  /** Sum of the visible consumers' projected viewport area. */
  readonly projectedConsumerArea: number;
}

export const MAX_ACTIVE_PLANAR_REFLECTION_SOURCES = 2;

const VECTOR_EPSILON_SQUARED = 1e-16;

function isFiniteVector(vector: ReflectionVector3): boolean {
  return (
    Number.isFinite(vector.x) &&
    Number.isFinite(vector.y) &&
    Number.isFinite(vector.z)
  );
}

function squaredDistance(a: ReflectionVector3, b: ReflectionVector3): number {
  const x = a.x - b.x;
  const y = a.y - b.y;
  const z = a.z - b.z;
  return x * x + y * y + z * z;
}

function compareStableIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isValidSphere<SourceId extends string>(
  source: SphereReflectionSourceCandidate<SourceId>,
): boolean {
  return (
    source.visible &&
    Number.isFinite(source.radius) &&
    source.radius > 0 &&
    Number.isFinite(source.priority) &&
    isFiniteVector(source.center)
  );
}

function sphereNormalizedDistance<SourceId extends string>(
  objectCenter: ReflectionVector3,
  source: SphereReflectionSourceCandidate<SourceId>,
): number {
  return Math.sqrt(squaredDistance(objectCenter, source.center)) / source.radius;
}

/**
 * Resolve one reflection source for a renderable object.
 *
 * A visible, valid manual source wins. Planar sources are only returned for a
 * manual assignment. Invalid assignments resume automatic spherical lookup,
 * which considers only probes containing the object's bounds center.
 */
export function selectReflectionSource<SourceId extends string>(
  input: ReflectionSourceSelectionInput<SourceId>,
): ReflectionSourceSelection<SourceId> {
  if (input.reflectionSourceId !== null) {
    const manual = input.sources.find(
      (source) => source.id === input.reflectionSourceId,
    );
    if (manual?.shape === 'planar' && manual.visible) {
      return {
        kind: 'planar',
        sourceId: manual.id,
        mode: 'manual',
      };
    }
    if (manual?.shape === 'sphere' && isValidSphere(manual)) {
      return {
        kind: 'sphere',
        sourceId: manual.id,
        mode: 'manual',
        normalizedDistance: isFiniteVector(input.objectCenter)
          ? sphereNormalizedDistance(input.objectCenter, manual)
          : Number.POSITIVE_INFINITY,
      };
    }
  }

  if (!isFiniteVector(input.objectCenter)) {
    return { kind: 'environment', mode: 'fallback' };
  }

  const automatic = input.sources
    .filter(
      (source): source is SphereReflectionSourceCandidate<SourceId> =>
        source.shape === 'sphere' && isValidSphere(source),
    )
    .map((source) => ({
      source,
      normalizedDistance: sphereNormalizedDistance(input.objectCenter, source),
    }))
    .filter(({ normalizedDistance }) => normalizedDistance <= 1)
    .sort((a, b) => {
      if (a.source.priority !== b.source.priority) {
        return b.source.priority - a.source.priority;
      }
      if (a.normalizedDistance !== b.normalizedDistance) {
        return a.normalizedDistance - b.normalizedDistance;
      }
      return compareStableIds(a.source.id, b.source.id);
    })[0];

  if (automatic === undefined) {
    return { kind: 'environment', mode: 'fallback' };
  }
  return {
    kind: 'sphere',
    sourceId: automatic.source.id,
    mode: 'automatic',
    normalizedDistance: automatic.normalizedDistance,
  };
}

/** Select the at-most-two planar targets that may render this frame. */
export function selectActivePlanarReflectionSourceIds<SourceId extends string>(
  candidates: readonly PlanarReflectionBudgetCandidate<SourceId>[],
): readonly SourceId[] {
  return candidates
    .filter(
      (candidate) =>
        candidate.visible &&
        candidate.frontFacing &&
        Number.isFinite(candidate.visibleConsumerCount) &&
        candidate.visibleConsumerCount > 0 &&
        Number.isFinite(candidate.priority) &&
        Number.isFinite(candidate.projectedConsumerArea) &&
        candidate.projectedConsumerArea >= 0,
    )
    .sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      if (a.projectedConsumerArea !== b.projectedConsumerArea) {
        return b.projectedConsumerArea - a.projectedConsumerArea;
      }
      return compareStableIds(a.id, b.id);
    })
    .slice(0, MAX_ACTIVE_PLANAR_REFLECTION_SOURCES)
    .map((candidate) => candidate.id);
}

function dot(a: ReflectionVector3, b: ReflectionVector3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalized(vector: ReflectionVector3): ReflectionVector3 | null {
  if (!isFiniteVector(vector)) return null;
  const lengthSquared = dot(vector, vector);
  if (lengthSquared <= VECTOR_EPSILON_SQUARED) return null;
  const inverseLength = 1 / Math.sqrt(lengthSquared);
  return {
    x: vector.x * inverseLength,
    y: vector.y * inverseLength,
    z: vector.z * inverseLength,
  };
}

/**
 * CPU reference for spherical cubemap parallax correction.
 * Invalid probes and fragments outside the influence sphere use the original
 * normalized reflection direction, matching the intended shader fallback.
 */
export function sphereParallaxCorrectedDirection(
  surfacePosition: ReflectionVector3,
  reflectionDirection: ReflectionVector3,
  probeCenter: ReflectionVector3,
  probeRadius: number,
): ReflectionVector3 {
  const direction = normalized(reflectionDirection) ?? { x: 0, y: 0, z: 0 };
  if (
    !isFiniteVector(surfacePosition) ||
    !isFiniteVector(probeCenter) ||
    !Number.isFinite(probeRadius) ||
    probeRadius <= 0 ||
    dot(direction, direction) <= VECTOR_EPSILON_SQUARED
  ) {
    return direction;
  }

  const offset = {
    x: surfacePosition.x - probeCenter.x,
    y: surfacePosition.y - probeCenter.y,
    z: surfacePosition.z - probeCenter.z,
  };
  const radiusSquared = probeRadius * probeRadius;
  const offsetLengthSquared = dot(offset, offset);
  if (offsetLengthSquared > radiusSquared) return direction;

  const projectedOffset = dot(offset, direction);
  const discriminant =
    projectedOffset * projectedOffset - (offsetLengthSquared - radiusSquared);
  if (discriminant < 0) return direction;

  const distanceToSphere = -projectedOffset + Math.sqrt(discriminant);
  const hitFromCenter = {
    x: offset.x + direction.x * distanceToSphere,
    y: offset.y + direction.y * distanceToSphere,
    z: offset.z + direction.z * distanceToSphere,
  };
  return normalized(hitFromCenter) ?? direction;
}

/**
 * Transform a local normal by the inverse transpose of an orthogonal TRS
 * matrix represented by its scaled world axes.
 */
export function transformTrsNormalInverseTranspose(
  localNormal: ReflectionVector3,
  worldAxisX: ReflectionVector3,
  worldAxisY: ReflectionVector3,
  worldAxisZ: ReflectionVector3,
): ReflectionVector3 {
  const xLengthSquared = dot(worldAxisX, worldAxisX);
  const yLengthSquared = dot(worldAxisY, worldAxisY);
  const zLengthSquared = dot(worldAxisZ, worldAxisZ);
  if (
    !isFiniteVector(localNormal) ||
    !isFiniteVector(worldAxisX) ||
    !isFiniteVector(worldAxisY) ||
    !isFiniteVector(worldAxisZ) ||
    xLengthSquared <= VECTOR_EPSILON_SQUARED ||
    yLengthSquared <= VECTOR_EPSILON_SQUARED ||
    zLengthSquared <= VECTOR_EPSILON_SQUARED
  ) {
    return { x: 0, y: 0, z: 0 };
  }

  const transformed = {
    x:
      worldAxisX.x * (localNormal.x / xLengthSquared) +
      worldAxisY.x * (localNormal.y / yLengthSquared) +
      worldAxisZ.x * (localNormal.z / zLengthSquared),
    y:
      worldAxisX.y * (localNormal.x / xLengthSquared) +
      worldAxisY.y * (localNormal.y / yLengthSquared) +
      worldAxisZ.y * (localNormal.z / zLengthSquared),
    z:
      worldAxisX.z * (localNormal.x / xLengthSquared) +
      worldAxisY.z * (localNormal.y / yLengthSquared) +
      worldAxisZ.z * (localNormal.z / zLengthSquared),
  };
  return normalized(transformed) ?? { x: 0, y: 0, z: 0 };
}
