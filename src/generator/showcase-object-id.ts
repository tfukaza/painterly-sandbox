import {
  SHOWCASE_OBJECT_IDS,
  type ShowcaseObjectId,
} from './showcase-material.js';
import { runtimeId, type SceneObjectId } from '../project/ids.js';

export const SHOWCASE_OBJECT_ID_CHANNEL_MAX = 255;

const CANONICAL_SCENE_OBJECT_BYTES = new Map<SceneObjectId, number>(
  SHOWCASE_OBJECT_IDS.map((objectId, index) => [
    runtimeId('object', objectId),
    index + 1,
  ]),
);

/** Stable 32-bit FNV-1a hash for the ASCII-only runtime ID format. */
function hashSceneObjectId(objectId: SceneObjectId): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < objectId.length; index += 1) {
    hash ^= objectId.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function nextAvailableByte(
  preferredByte: number,
  occupiedBytes: ReadonlySet<number>,
): number {
  for (let offset = 0; offset < SHOWCASE_OBJECT_ID_CHANNEL_MAX; offset += 1) {
    const candidate =
      ((preferredByte - 1 + offset) % SHOWCASE_OBJECT_ID_CHANNEL_MAX) + 1;
    if (!occupiedBytes.has(candidate)) {
      return candidate;
    }
  }

  throw new RangeError(
    `The 8-bit object-ID channel supports at most ${SHOWCASE_OBJECT_ID_CHANNEL_MAX} live objects.`,
  );
}

/**
 * Assigns each unique object in a live ordered set a nonzero 8-bit identifier.
 *
 * Canonical showcase objects retain bytes 1..5. All other objects start at a
 * deterministic hash-derived byte and resolve collisions by linear probing in
 * input order. Repeating the same ordered set therefore produces the same
 * assignment on every run. Duplicate IDs are ignored after their first entry.
 */
export function assignSceneObjectIdBytes(
  orderedObjectIds: readonly SceneObjectId[],
): ReadonlyMap<SceneObjectId, number> {
  const uniqueObjectIds = [...new Set(orderedObjectIds)];
  if (uniqueObjectIds.length > SHOWCASE_OBJECT_ID_CHANNEL_MAX) {
    throw new RangeError(
      `The 8-bit object-ID channel supports at most ${SHOWCASE_OBJECT_ID_CHANNEL_MAX} live objects; received ${uniqueObjectIds.length}.`,
    );
  }

  const byteByObjectId = new Map<SceneObjectId, number>();
  const occupiedBytes = new Set<number>();

  // Claim canonical values first so document position cannot change them.
  for (const objectId of uniqueObjectIds) {
    const canonicalByte = CANONICAL_SCENE_OBJECT_BYTES.get(objectId);
    if (canonicalByte === undefined) {
      continue;
    }
    byteByObjectId.set(objectId, canonicalByte);
    occupiedBytes.add(canonicalByte);
  }

  for (const objectId of uniqueObjectIds) {
    if (byteByObjectId.has(objectId)) {
      continue;
    }
    const preferredByte =
      (hashSceneObjectId(objectId) % SHOWCASE_OBJECT_ID_CHANNEL_MAX) + 1;
    const assignedByte = nextAvailableByte(preferredByte, occupiedBytes);
    byteByObjectId.set(objectId, assignedByte);
    occupiedBytes.add(assignedByte);
  }

  // Return entries in live-set order even though canonical slots were claimed
  // first internally.
  return new Map(
    uniqueObjectIds.map((objectId) => [objectId, byteByObjectId.get(objectId)!]),
  );
}

/** Normalized form of {@link assignSceneObjectIdBytes} for an MRT channel. */
export function encodeSceneObjectIds(
  orderedObjectIds: readonly SceneObjectId[],
): ReadonlyMap<SceneObjectId, number> {
  return new Map(
    [...assignSceneObjectIdBytes(orderedObjectIds)].map(([objectId, byte]) => [
      objectId,
      byte / SHOWCASE_OBJECT_ID_CHANNEL_MAX,
    ]),
  );
}

/**
 * Stable normalized object identifier for the painterly auxiliary MRT.
 *
 * The cleared background remains zero. Showcase objects occupy byte values
 * 1..N in the canonical SHOWCASE_OBJECT_IDS order, making the value safe to
 * store in either an 8-bit normalized or floating-point attachment.
 */
export function encodeShowcaseObjectId(objectId: ShowcaseObjectId): number {
  return (SHOWCASE_OBJECT_IDS.indexOf(objectId) + 1) /
    SHOWCASE_OBJECT_ID_CHANNEL_MAX;
}
