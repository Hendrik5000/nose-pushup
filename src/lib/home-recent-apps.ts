import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export const HOME_RECENT_APPS_MAX = 8;
const MAX_STORED_BYTES = 4_096;
export const HOME_RECENT_APPS_EVENT = "alo-home-recent-apps-changed";
const MAX_RECENT_OPENS = 12;
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30;

export function homeRecentAppsStorageKey(userId: string) {
  if (!userId.trim()) throw new Error("Ein angemeldetes Alo-Konto ist erforderlich.");
  return scopedStorageKey("alo-home-recent-apps-v1", userId);
}

type HomeRecentAppEntry = { id: string; at: number; opens?: number[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseEntries(value: unknown, now: number): HomeRecentAppEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: HomeRecentAppEntry[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    const id = item.id.trim();
    if (!id || id.length > 200) continue;
    const at = typeof item.at === "number" && Number.isFinite(item.at) ? item.at : 0;
    if (at <= 0 || now - at > MAX_AGE_MS || at > now + 60_000) continue;
    if (!entries.some((entry) => entry.id === id)) {
      const observed = Array.isArray(item.opens) ? item.opens : [];
      const opens = [
        ...new Set([
          at,
          ...observed.filter(
            (value): value is number =>
              typeof value === "number" &&
              Number.isFinite(value) &&
              value > 0 &&
              now - value <= MAX_AGE_MS &&
              value <= now + 60_000,
          ),
        ]),
      ]
        .sort((a, b) => b - a)
        .slice(0, MAX_RECENT_OPENS);
      entries.push({ id, at, opens });
    }
  }
  return entries.sort((a, b) => b.at - a.at);
}

export function loadRecentHomeAppIds(
  storage: Pick<Storage, "getItem">,
  userId: string,
  now = Date.now(),
): string[] {
  try {
    const raw = storage.getItem(homeRecentAppsStorageKey(userId));
    if (!raw || raw.length > MAX_STORED_BYTES) return [];
    return parseEntries(JSON.parse(raw) as unknown, now)
      .slice(0, HOME_RECENT_APPS_MAX)
      .map((entry) => entry.id);
  } catch {
    return [];
  }
}

export function rememberHomeAppOpen(
  storage: Pick<Storage, "getItem" | "setItem">,
  userId: string,
  appId: string,
  now = Date.now(),
): string[] {
  const id = appId.trim();
  if (!id || id.length > 200 || !Number.isFinite(now) || now <= 0)
    return loadRecentHomeAppIds(storage, userId, now);
  let previous: HomeRecentAppEntry[] = [];
  try {
    const raw = storage.getItem(homeRecentAppsStorageKey(userId));
    if (raw && raw.length <= MAX_STORED_BYTES) {
      previous = parseEntries(JSON.parse(raw) as unknown, now);
    }
  } catch {
    previous = [];
  }
  const existing = previous.find((entry) => entry.id === id);
  const opens = [...new Set([now, ...(existing?.opens ?? [])])]
    .sort((a, b) => b - a)
    .slice(0, MAX_RECENT_OPENS);
  const next = [{ id, at: now, opens }, ...previous.filter((entry) => entry.id !== id)].slice(
    0,
    HOME_RECENT_APPS_MAX,
  );
  try {
    const key = homeRecentAppsStorageKey(userId);
    storage.setItem(key, JSON.stringify(next));
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent(HOME_RECENT_APPS_EVENT, { detail: key }));
      } catch {
        /* optional UI notification */
      }
    }
  } catch {
    /* recent list stays session-only */
  }
  return next.map((entry) => entry.id);
}

export function forgetRecentHomeApps(storage: Pick<Storage, "removeItem">, userId: string): void {
  try {
    const key = homeRecentAppsStorageKey(userId);
    storage.removeItem(key);
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent(HOME_RECENT_APPS_EVENT, { detail: key }));
      } catch {
        /* optional UI notification */
      }
    }
  } catch {
    /* nothing to forget */
  }
}

/** Counts at most twelve actual recorded opens per app from the last thirty days.
 * Legacy recents provide one observed open, never an invented usage history.
 */
export function frequentHomeAppSuggestions<T extends { id: string }>(
  storage: Pick<Storage, "getItem"> | null,
  userId: string,
  candidates: readonly T[],
  now = Date.now(),
): Array<{ app: T; observedOpens: number }> {
  if (!storage || !userId.trim()) return [];
  try {
    const raw = storage.getItem(homeRecentAppsStorageKey(userId));
    if (!raw || raw.length > MAX_STORED_BYTES) return [];
    const allowed = new Map(candidates.map((app) => [app.id, app]));
    return parseEntries(JSON.parse(raw), now)
      .filter((entry) => allowed.has(entry.id) && (entry.opens?.length ?? 0) >= 2)
      .sort((a, b) => (b.opens?.length ?? 0) - (a.opens?.length ?? 0) || b.at - a.at)
      .slice(0, 2)
      .map((entry) => ({ app: allowed.get(entry.id)!, observedOpens: entry.opens?.length ?? 0 }));
  } catch {
    return [];
  }
}

export function homeDayGreeting(hour: number): string {
  if (!Number.isFinite(hour)) return "Guten Tag";
  const normalized = ((Math.round(hour) % 24) + 24) % 24;
  if (normalized < 5) return "Gute Nacht";
  if (normalized < 11) return "Guten Morgen";
  if (normalized < 18) return "Guten Tag";
  return "Guten Abend";
}
