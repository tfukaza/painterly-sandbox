import type { SceneObjectId } from '../project/ids.js';

export const OBJECT_ID_CHANNEL_MAX = 255;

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
  for (let offset = 0; offset < OBJECT_ID_CHANNEL_MAX; offset += 1) {
    const candidate =
      ((preferredByte - 1 + offset) % OBJECT_ID_CHANNEL_MAX) + 1;
    if (!occupiedBytes.has(candidate)) {
      return candidate;
    }
  }

  throw new RangeError(
    `The 8-bit object-ID channel supports at most ${OBJECT_ID_CHANNEL_MAX} live objects.`,
  );
}

/**
 * Assigns each unique object in a live ordered set a nonzero 8-bit identifier.
 *
 * IDs start at a deterministic hash-derived byte and resolve collisions by
 * linear probing in lexical ID order. Repeating or reordering the same live set
 * therefore produces the same assignment on every run. Duplicate IDs are
 * ignored after their first entry, and the returned map preserves input order.
 */
export function assignSceneObjectIdBytes(
  orderedObjectIds: readonly SceneObjectId[],
): ReadonlyMap<SceneObjectId, number> {
  const uniqueObjectIds = [...new Set(orderedObjectIds)];
  if (uniqueObjectIds.length > OBJECT_ID_CHANNEL_MAX) {
    throw new RangeError(
      `The 8-bit object-ID channel supports at most ${OBJECT_ID_CHANNEL_MAX} live objects; received ${uniqueObjectIds.length}.`,
    );
  }

  const byteByObjectId = new Map<SceneObjectId, number>();
  const occupiedBytes = new Set<number>();

  for (const objectId of [...uniqueObjectIds].sort()) {
    const preferredByte =
      (hashSceneObjectId(objectId) % OBJECT_ID_CHANNEL_MAX) + 1;
    const assignedByte = nextAvailableByte(preferredByte, occupiedBytes);
    byteByObjectId.set(objectId, assignedByte);
    occupiedBytes.add(assignedByte);
  }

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
      byte / OBJECT_ID_CHANNEL_MAX,
    ]),
  );
}
