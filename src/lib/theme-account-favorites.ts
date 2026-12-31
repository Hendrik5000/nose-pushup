import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { THEMES, isThemeId, type ThemeId } from "./theme";

export const LEGACY_THEME_FAVORITES_KEY = "alo-theme-favorites";
export type ThemeFavorites = ThemeId[];
export const themeFavoritesKey = (owner: string) => scopedStorageKey("alo-theme-favorites", owner);

export function validThemeFavorites(value: unknown): value is ThemeFavorites {
  return (
    Array.isArray(value) &&
    value.length <= THEMES.length &&
    value.every(isThemeId) &&
    new Set(value).size === value.length
  );
}

/** Missing is not an explicit empty list. Corruption must never erase the cloud copy. */
export function readThemeFavoritePreference(
  owner: string,
  storage: Pick<Storage, "getItem">,
): ThemeFavorites | null {
  if (!owner) throw Error("Konto fehlt.");
  const raw = storage.getItem(themeFavoritesKey(owner));
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (!validThemeFavorites(value)) throw Error("Ungültige Farbwelt-Favoriten.");
  return value;
}
export function writeThemeFavoritePreference(
  owner: string,
  value: unknown,
  storage: Pick<Storage, "setItem">,
) {
  if (!owner || !validThemeFavorites(value)) throw Error("Ungültige Farbwelt-Favoriten.");
  storage.setItem(themeFavoritesKey(owner), JSON.stringify(value));
}

/** The old unscoped device list has no known owner; only expose it via explicit adoption. */
export function readLegacyThemeFavorites(storage: Pick<Storage, "getItem">): ThemeFavorites {
  try {
    const value: unknown = JSON.parse(storage.getItem(LEGACY_THEME_FAVORITES_KEY) ?? "[]");
    return Array.isArray(value) ? [...new Set(value.filter(isThemeId))] : [];
  } catch {
    return [];
  }
}
