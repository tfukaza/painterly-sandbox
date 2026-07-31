// Every caller gets exactly one legacy slot, and all four have already spent
// theirs on the `terrain-lab:` era. That is why the `painterly-shader:` key
// prefix survived the rename to Painterly Sandbox: renaming it again would
// either strand saved graphs, environments, world-editor state and showcase
// materials, or force this helper to carry a chain of legacy keys — for no
// user-visible gain. Rename the prefix only alongside that rework.
export interface StoredValue {
  raw: string;
  sourceKey: string;
}

export function readStoredValue(
  storageKey: string,
  legacyStorageKey: string,
): StoredValue | null {
  const current = localStorage.getItem(storageKey);
  if (current !== null) return { raw: current, sourceKey: storageKey };
  const legacy = localStorage.getItem(legacyStorageKey);
  return legacy === null
    ? null
    : { raw: legacy, sourceKey: legacyStorageKey };
}

export function finishStorageMigration(
  stored: StoredValue,
  storageKey: string,
  legacyStorageKey: string,
): void {
  if (stored.sourceKey !== legacyStorageKey) return;
  try {
    localStorage.setItem(storageKey, stored.raw);
    localStorage.removeItem(legacyStorageKey);
  } catch {
    // Keep the legacy value when storage cannot accept the migrated copy.
  }
}

export function clearStoredValues(
  storageKey: string,
  legacyStorageKey: string,
): void {
  localStorage.removeItem(storageKey);
  localStorage.removeItem(legacyStorageKey);
}
