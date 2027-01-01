import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { safeStorage, type StorageLike } from "./local-store";
import {
  LOCAL_ONLY_DOCK_APP_IDS,
  validLocalNewsDockSnapshot,
  type DockAccountSnapshot,
} from "./dock-account-snapshot";

/** A separate device-only arrangement preserves the existing cloud-compatible account layout. */
export const newsLocalDockKey = (owner: string) =>
  scopedStorageKey("alo-local-news-dock-v1", owner);
const current = (owner: string, epoch: number) =>
  Boolean(owner) && getAloOwner() === owner && getAloOwnerEpoch() === epoch;

export function usesLocalOnlyDockApps(value: DockAccountSnapshot) {
  const { pins, folders, profiles } = value;
  const apps = [
    ...pins,
    ...folders.flatMap((folder) => folder.apps),
    ...(profiles.phone ?? []),
    ...(profiles.wide ?? []),
    ...profiles.named.flatMap((profile) => profile.pins),
  ];
  return apps.some((id) => (LOCAL_ONLY_DOCK_APP_IDS as readonly string[]).includes(id));
}

function parse(raw: string | null): DockAccountSnapshot | null {
  if (raw === null) return null;
  if (raw.length > 30000) throw Error("Lokale News-Anordnung beschädigt.");
  const value: unknown = JSON.parse(raw);
  if (!validLocalNewsDockSnapshot(value)) throw Error("Lokale News-Anordnung ungültig.");
  return value;
}

export function readNewsLocalDock(
  owner: string,
  epoch: number,
  storage: Pick<StorageLike, "getItem"> | null = safeStorage(),
): DockAccountSnapshot | null {
  if (!current(owner, epoch) || !storage) return null;
  try {
    return parse(storage.getItem(newsLocalDockKey(owner)));
  } catch {
    return null;
  }
}

export function writeNewsLocalDock(
  owner: string,
  epoch: number,
  snapshot: DockAccountSnapshot,
  storage: Pick<StorageLike, "getItem" | "setItem"> | null = safeStorage(),
): boolean {
  if (!current(owner, epoch) || !storage || !validLocalNewsDockSnapshot(snapshot)) return false;
  try {
    const key = newsLocalDockKey(owner);
    // Never silently replace a malformed existing arrangement with a new one.
    parse(storage.getItem(key));
    const raw = JSON.stringify(snapshot);
    if (raw.length > 30000 || !current(owner, epoch)) return false;
    storage.setItem(key, raw);
    return current(owner, epoch) && storage.getItem(key) === raw;
  } catch {
    return false;
  }
}

/** Explicit removal only; the original cloud-compatible Dock key is never written here. */
export function clearNewsLocalDock(
  owner: string,
  epoch: number,
  storage: Pick<StorageLike, "getItem" | "removeItem"> | null = safeStorage(),
): boolean {
  if (!current(owner, epoch) || !storage) return false;
  try {
    storage.removeItem(newsLocalDockKey(owner));
    return current(owner, epoch) && storage.getItem(newsLocalDockKey(owner)) === null;
  } catch {
    return false;
  }
}
