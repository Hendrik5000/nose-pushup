import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { safeStorage, type StorageLike } from "./local-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export const CONTROL_CENTER = "alo-control-center";
/** Everything that goes on, the spaces and how Alo looks, above the current page. */
export const openControlCenter = () => window.dispatchEvent(new Event(CONTROL_CENTER));

/** Something the island shows was changed from outside of its own place. */
export const ISLAND_CHANGED = "alo-island-changed";

const current = (owner: string, epoch: number) =>
  Boolean(owner) && getAloOwner() === owner && getAloOwnerEpoch() === epoch;

/** A personal opt-in, scoped to this backend and owner. Never adopt the unowned old setting. */
export function isIslandAlways(
  owner: string,
  epoch: number,
  storage: Pick<StorageLike, "getItem"> | null = safeStorage(),
): boolean {
  if (!current(owner, epoch) || !storage) return false;
  try {
    return storage.getItem(scopedStorageKey("alo-island-always", owner)) === "true";
  } catch {
    return false;
  }
}
export function setIslandAlways(
  owner: string,
  epoch: number,
  on: boolean,
  storage: Pick<StorageLike, "setItem"> | null = safeStorage(),
): boolean {
  if (!current(owner, epoch) || !storage) return false;
  try {
    storage.setItem(scopedStorageKey("alo-island-always", owner), String(on));
  } catch {
    return false;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ISLAND_CHANGED));
  return current(owner, epoch);
}
