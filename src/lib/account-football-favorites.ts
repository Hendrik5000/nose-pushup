import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import {
  FOOTBALL_FAVORITES_LIMIT,
  parseFootballFavorites,
  toggleFootballFavorite,
} from "./football-favorites";

export const ACCOUNT_FOOTBALL_FAVORITES = "alo-account-football-favorites";
export function isSportsAccountCurrent(owner: string, epoch: number) {
  return getAloOwner() === owner && getAloOwnerEpoch() === epoch;
}
export function footballFavoritesKey(owner: string) {
  return scopedStorageKey(ACCOUNT_FOOTBALL_FAVORITES, owner);
}
type FavoriteStorage = Pick<Storage, "getItem" | "setItem">;
export function readAccountFootballFavorites(
  owner: string,
  epoch: number,
  storage: FavoriteStorage | null,
): string[] {
  if (!storage || !isSportsAccountCurrent(owner, epoch)) return [];
  try {
    return parseFootballFavorites(JSON.parse(storage.getItem(footballFavoritesKey(owner)) ?? "[]"));
  } catch {
    return [];
  }
}
export function toggleAccountFootballFavorite(
  owner: string,
  epoch: number,
  team: string,
  storage: FavoriteStorage | null,
): { ok: true; teams: string[] } | { ok: false; reason: "storage" | "limit" | "account" } {
  if (!isSportsAccountCurrent(owner, epoch)) return { ok: false, reason: "account" };
  if (!storage) return { ok: false, reason: "storage" };
  try {
    const key = footballFavoritesKey(owner);
    const current = parseFootballFavorites(JSON.parse(storage.getItem(key) ?? "[]"));
    const name = team.trim().slice(0, 80);
    if (name && !current.includes(name) && current.length >= FOOTBALL_FAVORITES_LIMIT)
      return { ok: false, reason: "limit" };
    const next = toggleFootballFavorite(current, name);
    if (!isSportsAccountCurrent(owner, epoch)) return { ok: false, reason: "account" };
    storage.setItem(key, JSON.stringify(next));
    return { ok: true, teams: next };
  } catch {
    return { ok: false, reason: "storage" };
  }
}
