import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { isKnownTool, type AnyToolId } from "./tool-groups";

export const MAX_TOOL_FAVORITES = 6;
export const TOOL_FAVORITES_CHANGE = "alo-tool-favorites-change";
export const toolFavoritesKey = (owner: string) => scopedStorageKey("alo-tool-favorites-v1", owner);

export function normalizeToolFavorites(value: unknown): AnyToolId[] {
  return Array.isArray(value)
    ? [...new Set(value.filter(isKnownTool))].slice(0, MAX_TOOL_FAVORITES)
    : [];
}
export function nextToolFavorites(value: unknown, id: unknown): AnyToolId[] {
  const previous = normalizeToolFavorites(value);
  if (!isKnownTool(id)) throw new Error("Unbekanntes Werkzeug.");
  if (previous.includes(id)) return previous.filter((one) => one !== id);
  if (previous.length >= MAX_TOOL_FAVORITES)
    throw new Error("Maximal sechs Werkzeugfavoriten möglich.");
  return [...previous, id];
}
function readRaw(owner: string): AnyToolId[] {
  const raw = window.localStorage.getItem(toolFavoritesKey(owner));
  if (!raw || raw.length > 4096) return [];
  try {
    return normalizeToolFavorites(JSON.parse(raw));
  } catch {
    return [];
  }
}
function current(owner: string, epoch: number) {
  return Boolean(owner) && getAloOwner() === owner && getAloOwnerEpoch() === epoch;
}
export function readToolFavorites(owner: string, epoch: number): AnyToolId[] {
  if (!current(owner, epoch)) return [];
  try {
    return readRaw(owner);
  } catch {
    return [];
  }
}
/** Explicitly selected public IDs only, scoped to the current account and backend. */
export function toggleToolFavorite(owner: string, epoch: number, id: unknown): AnyToolId[] {
  if (!current(owner, epoch)) throw new Error("Konto gewechselt.");
  const next = nextToolFavorites(readRaw(owner), id);
  if (!current(owner, epoch)) throw new Error("Konto gewechselt.");
  const key = toolFavoritesKey(owner);
  const json = JSON.stringify(next);
  window.localStorage.setItem(key, json);
  if (window.localStorage.getItem(key) !== json)
    throw new Error("Favoriten konnten nicht gespeichert werden.");
  window.dispatchEvent(new CustomEvent(TOOL_FAVORITES_CHANGE, { detail: { owner, epoch } }));
  return next;
}
