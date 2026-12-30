import { useSyncExternalStore } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";

/** What somebody wears from their character, on their own profile and on this device. */
export type LifeLook = { frame: string; badge: string };
const EVENT = "alo-life-look";
const key = (owner: string) => scopedStorageKey("alo-life-look-v1", owner);
const read = (owner: string) => {
  try {
    return localStorage.getItem(key(owner)) ?? "";
  } catch {
    return "";
  }
};
export function parseLifeLook(raw: string): LifeLook {
  try {
    const { frame, badge } = JSON.parse(raw) as Partial<LifeLook>;
    const known = (value: unknown, kind: string) =>
      typeof value === "string" && new RegExp(`^${kind}-[a-z]+(-[123])?$`).test(value) ? value : "";
    return { frame: known(frame, "frame"), badge: known(badge, "badge") };
  } catch {
    return { frame: "", badge: "" };
  }
}
export function saveLifeLook(owner: string, look: LifeLook): boolean {
  try {
    localStorage.setItem(key(owner), JSON.stringify(look));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}
const listen = (change: () => void) => {
  window.addEventListener(EVENT, change);
  window.addEventListener("storage", change);
  return () => {
    window.removeEventListener(EVENT, change);
    window.removeEventListener("storage", change);
  };
};
export function useLifeLook(owner: string): LifeLook {
  const raw = useSyncExternalStore(
    listen,
    () => read(owner),
    () => "",
  );
  return parseLifeLook(raw);
}
