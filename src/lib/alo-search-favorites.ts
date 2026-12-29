import { scopedStorageKey } from "../integrations/supabase/backendScope";

/** Only known catalogue identity is stored; no private query, message, title or text. */
export type PublicSearchIdentity = { id: string; source: string; path: string };
export const MAX_SEARCH_FAVORITES = 12;
export const searchFavoriteKey = (entry: PublicSearchIdentity) =>
  JSON.stringify([entry.source, entry.id]);
export function pinnableCatalogue<T extends PublicSearchIdentity>(catalogue: readonly T[]): T[] {
  return catalogue.filter((entry) => entry.path !== "/admin" && entry.id !== "alo-admin");
}
export function normalizeSearchFavorites<T extends PublicSearchIdentity>(
  value: unknown,
  catalogue: readonly T[],
): string[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set(pinnableCatalogue(catalogue).map(searchFavoriteKey));
  return [
    ...new Set(value.filter((key): key is string => typeof key === "string" && allowed.has(key))),
  ].slice(0, MAX_SEARCH_FAVORITES);
}
export function resolveSearchFavorites<T extends PublicSearchIdentity>(
  keys: readonly string[],
  catalogue: readonly T[],
): T[] {
  const catalog = new Map(
    pinnableCatalogue(catalogue).map((entry) => [searchFavoriteKey(entry), entry]),
  );
  return normalizeSearchFavorites(keys, catalogue).flatMap((key) => {
    const hit = catalog.get(key);
    return hit ? [hit] : [];
  });
}
export const searchFavoritesStorageKey = (userId: string) =>
  scopedStorageKey("alo-search-favorites-v1", userId);
type StorageLike = Pick<Storage, "getItem" | "setItem">;
export function readSearchFavorites<T extends PublicSearchIdentity>(
  storage: Pick<Storage, "getItem"> | null,
  userId: string | null,
  catalogue: readonly T[],
): string[] {
  if (!storage || !userId?.trim()) return [];
  try {
    const raw = storage.getItem(searchFavoritesStorageKey(userId));
    return raw && raw.length <= 8192 ? normalizeSearchFavorites(JSON.parse(raw), catalogue) : [];
  } catch {
    return [];
  }
}
export function toggleSearchFavorite<T extends PublicSearchIdentity>(
  storage: StorageLike | null,
  userId: string | null,
  hit: T,
  catalogue: readonly T[],
): { keys: string[]; error?: string } {
  const keys = readSearchFavorites(storage, userId, catalogue);
  if (!storage || !userId?.trim())
    return { keys, error: "Bitte anmelden oder Gerätespeicher prüfen." };
  // The actual catalogue object is required; matching a private search hit's ID is insufficient.
  if (!pinnableCatalogue(catalogue).includes(hit))
    return { keys, error: "Nur Katalogtreffer können angeheftet werden." };
  const key = searchFavoriteKey(hit);
  if (!keys.includes(key) && keys.length >= MAX_SEARCH_FAVORITES)
    return { keys, error: `Maximal ${MAX_SEARCH_FAVORITES} Suchfavoriten.` };
  const next = keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key];
  try {
    storage.setItem(searchFavoritesStorageKey(userId), JSON.stringify(next));
    return { keys: next };
  } catch {
    return { keys, error: "Suchfavorit konnte nicht gespeichert werden." };
  }
}

export const taskPinsKey = (owner: string) => scopedStorageKey("alo-task-pins-v1", owner);
export function taskPins(raw: string | null): string[] {
  if (!raw || raw.length > 8192) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [
      ...new Set(
        value.filter(
          (key): key is string => typeof key === "string" && /^[a-zA-Z0-9:_-]{1,160}$/.test(key),
        ),
      ),
    ].slice(0, MAX_SEARCH_FAVORITES);
  } catch {
    return [];
  }
}
