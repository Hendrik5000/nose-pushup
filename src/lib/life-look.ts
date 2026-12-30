import { useSyncExternalStore } from "react";
import { getAloOwner, subscribeAloOwner } from "./alo-store";
import { normalizeLifeLook, type LifeLook } from "./account-preferences";
import {
  getAccountPreferenceStatus,
  readAccountPreference,
  saveAccountPreference,
  subscribeAccountPreference,
} from "./account-preferences-sync";

export type { LifeLook } from "./account-preferences";

/** Equipped cosmetics are private account preferences, not grants of abilities or XP. */
export function parseLifeLook(raw: string): LifeLook {
  try {
    return normalizeLifeLook(JSON.parse(raw));
  } catch {
    return normalizeLifeLook(null);
  }
}
export function saveLifeLook(owner: string, look: LifeLook): boolean {
  return saveAccountPreference(owner, "life-look", look);
}
export function useLifeLook(owner: string): LifeLook {
  const read = () =>
    getAloOwner() === owner
      ? JSON.stringify(readAccountPreference(owner, "life-look") ?? normalizeLifeLook(null))
      : "";
  const raw = useSyncExternalStore(
    (change) => {
      const unsubscribe = subscribeAccountPreference(owner, "life-look", change);
      const unsubscribeOwner = subscribeAloOwner(change);
      window.addEventListener("storage", change);
      return () => {
        unsubscribe();
        unsubscribeOwner();
        window.removeEventListener("storage", change);
      };
    },
    read,
    () => "",
  );
  return parseLifeLook(raw);
}

export function useLifeLookStatus(owner: string) {
  return useSyncExternalStore(
    (change) => subscribeAccountPreference(owner, "life-look", change, true),
    () => getAccountPreferenceStatus(owner, "life-look"),
    () => "local" as const,
  );
}
