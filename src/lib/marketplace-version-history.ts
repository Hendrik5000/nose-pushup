import { scopedStorageKey } from "../integrations/supabase/backendScope";

export type CatalogVersionSnapshot = {
  version: string;
  name: string;
  description: string;
  permissions: string[];
  observedAt: number;
};
type CatalogEntry = {
  id: string;
  version: string;
  name: string;
  description: string;
  permissions: readonly string[];
};
type StorageLike = Pick<Storage, "getItem" | "setItem">;
const MAX_HISTORY = 5;
const MAX_BYTES = 16_384;
const isId = (id: string) => /^[a-zA-Z0-9_-]{1,160}$/.test(id);

function snapshot(value: unknown): CatalogVersionSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Partial<CatalogVersionSnapshot>;
  if (
    typeof entry.version !== "string" ||
    !entry.version ||
    entry.version.length > 40 ||
    typeof entry.name !== "string" ||
    !entry.name ||
    entry.name.length > 200 ||
    typeof entry.description !== "string" ||
    entry.description.length > 1000 ||
    !Array.isArray(entry.permissions) ||
    entry.permissions.length > 20 ||
    !entry.permissions.every((p) => typeof p === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(p)) ||
    typeof entry.observedAt !== "number" ||
    !Number.isSafeInteger(entry.observedAt) ||
    entry.observedAt < 0 ||
    entry.observedAt > 8_640_000_000_000_000
  )
    return null;
  return {
    version: entry.version,
    name: entry.name,
    description: entry.description,
    permissions: [...new Set(entry.permissions)].sort(),
    observedAt: entry.observedAt,
  };
}
function catalogKey(userId: string, appId: string) {
  return scopedStorageKey("alo-catalog-version-history-v1", userId) + ":" + appId;
}
function equal(left: CatalogVersionSnapshot, right: CatalogVersionSnapshot) {
  return (
    left.version === right.version &&
    left.name === right.name &&
    left.description === right.description &&
    left.permissions.join("\n") === right.permissions.join("\n")
  );
}
export function readCatalogVersionHistory(
  storage: Pick<Storage, "getItem"> | null,
  userId: string | null,
  appId: string,
): CatalogVersionSnapshot[] {
  if (!storage || !userId?.trim() || !isId(appId)) return [];
  try {
    const raw = storage.getItem(catalogKey(userId, appId));
    if (!raw || raw.length > MAX_BYTES) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(snapshot)
      .filter((entry): entry is CatalogVersionSnapshot => entry !== null)
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}
export function observeCatalogVersion(
  storage: StorageLike | null,
  userId: string | null,
  app: CatalogEntry,
  now = Date.now(),
): { entries: CatalogVersionSnapshot[]; saved: boolean } {
  if (!storage || !userId?.trim() || !isId(app.id)) return { entries: [], saved: false };
  const next = snapshot({ ...app, permissions: [...app.permissions], observedAt: now });
  if (!next) return { entries: [], saved: false };
  const previous = readCatalogVersionHistory(storage, userId, app.id);
  if (previous[0] && equal(previous[0], next)) return { entries: previous, saved: true };
  const entries = [next, ...previous].slice(0, MAX_HISTORY);
  try {
    const encoded = JSON.stringify(entries);
    if (encoded.length > MAX_BYTES) return { entries: previous, saved: false };
    storage.setItem(catalogKey(userId, app.id), encoded);
    return { entries, saved: true };
  } catch {
    return { entries: previous, saved: false };
  }
}
export function getCatalogVersionChanges(
  previous: CatalogVersionSnapshot,
  current: CatalogVersionSnapshot,
): string[] {
  const changes: string[] = [];
  if (previous.version !== current.version)
    changes.push(`Katalogversion: ${previous.version} → ${current.version}`);
  if (previous.name !== current.name) changes.push(`Name: ${previous.name} → ${current.name}`);
  if (previous.description !== current.description) changes.push("Beschreibung wurde geändert.");
  const added = current.permissions.filter(
    (permission) => !previous.permissions.includes(permission),
  );
  const removed = previous.permissions.filter(
    (permission) => !current.permissions.includes(permission),
  );
  if (added.length) changes.push("Neu angegebene Berechtigungen: " + added.join(", "));
  if (removed.length) changes.push("Nicht mehr angegebene Berechtigungen: " + removed.join(", "));
  return changes;
}
