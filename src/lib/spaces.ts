import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import type { AloToolId } from "./alo-tools";
import type { LayoutItem, WidgetId } from "./dashboard-layout";

/** Four further versions of the own overview, each for a part of the day. */
export const SPACE_IDS = ["school", "gym", "gaming", "night"] as const;
export type SpaceId = (typeof SPACE_IDS)[number];
export const isSpace = (value: unknown): value is SpaceId =>
  (SPACE_IDS as readonly unknown[]).includes(value);

type Shortcut = { label: string } & (
  { to: "/training" | "/games" | "/alarm" | "/health" | "/ai" | "/battle" } | { tool: AloToolId }
);
const widgets = (...ids: WidgetId[]): LayoutItem[] => ids.map((id) => ({ id, size: "md" }));
export const SPACES: Record<
  SpaceId,
  { name: string; line: string; sky: string; layout: LayoutItem[]; shortcuts: Shortcut[] }
> = {
  school: {
    name: "Schule",
    line: "Stundenplan und Aufgaben zuerst",
    sky: "/home-backgrounds/dawn.svg",
    layout: widgets("timetable", "tasks", "week", "suggestions"),
    shortcuts: [
      { label: "Lernkarten", tool: "cards" },
      { label: "Noten", tool: "grades" },
      { label: "Mira fragen", to: "/ai" },
    ],
  },
  gym: {
    name: "Gym",
    line: "Alles für dein Training",
    sky: "/home-backgrounds/forest.svg",
    layout: widgets("weeklyVolume", "dayStats", "battleStats", "pet"),
    shortcuts: [
      { label: "Training", to: "/training" },
      { label: "Glücksrad", tool: "wheel" },
      { label: "Boss-Kampf", tool: "boss" },
    ],
  },
  gaming: {
    name: "Gaming",
    line: "Spiele, Duelle und Freunde",
    sky: "/home-backgrounds/ocean.svg",
    layout: widgets("games", "battleStats", "nexus", "news"),
    shortcuts: [
      { label: "Spiele", to: "/games" },
      { label: "Spiel des Tages", tool: "arcade" },
      { label: "Tagesduell", tool: "duel" },
    ],
  },
  night: {
    name: "Nacht",
    line: "Ruhig in den Feierabend",
    sky: "/home-backgrounds/aurora.svg",
    layout: widgets("week", "tasks", "dayStats"),
    shortcuts: [
      { label: "Wecker", to: "/alarm" },
      { label: "Tagebuch", tool: "diary" },
      { label: "Schlaf", to: "/health" },
    ],
  },
};

export type SpaceState = {
  /** The one chosen by hand; none is the own overview. */
  chosen: SpaceId | null;
  auto: boolean;
  /** When each begins, in minutes of the day. It lasts until the next one begins. */
  starts: Record<SpaceId, number>;
};
export const DEFAULT_SPACES: SpaceState = {
  chosen: null,
  auto: false,
  starts: { school: 7 * 60, gym: 15 * 60, gaming: 18 * 60, night: 21 * 60 },
};
export function parseSpaces(raw: string | null): SpaceState {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<SpaceState> | null;
    const minute = (id: SpaceId) => {
      const value = saved?.starts?.[id];
      return Number.isInteger(value) && value! >= 0 && value! < 1440
        ? value!
        : DEFAULT_SPACES.starts[id];
    };
    return {
      chosen: isSpace(saved?.chosen) ? saved.chosen : null,
      auto: saved?.auto === true,
      starts: Object.fromEntries(SPACE_IDS.map((id) => [id, minute(id)])) as SpaceState["starts"],
    };
  } catch {
    return DEFAULT_SPACES;
  }
}

/** Which one is on now. There is no school on weekends, so the own overview stands there. */
export function spaceAt(state: SpaceState, now: Date): SpaceId | null {
  if (!state.auto) return state.chosen;
  const minute = now.getHours() * 60 + now.getMinutes();
  const order = [...SPACE_IDS].sort((a, b) => state.starts[a] - state.starts[b]);
  const begun = order.filter((id) => state.starts[id] <= minute);
  // Before the first one of a day the last one of yesterday goes on.
  const id = begun.at(-1) ?? order.at(-1)!;
  return id === "school" && [0, 6].includes(now.getDay()) ? null : id;
}

/** Each space keeps its own arrangement; the own overview and its pages stay untouched. */
export const spaceScope = (userId: string, id: SpaceId) => `home:${userId}:space:${id}`;

const EVENT = "alo-spaces";
const key = (userId: string) => scopedStorageKey("alo-spaces-v1", userId);
const listen = (change: () => void) => {
  window.addEventListener(EVENT, change);
  window.addEventListener("storage", change);
  return () => {
    window.removeEventListener(EVENT, change);
    window.removeEventListener("storage", change);
  };
};
export function useSpaces(userId: string) {
  const read = () => {
    try {
      return localStorage.getItem(key(userId));
    } catch {
      return null;
    }
  };
  const raw = useSyncExternalStore(listen, read, () => null);
  const state = useMemo(() => parseSpaces(raw), [raw]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!state.auto) return;
    const look = () => setNow(new Date());
    look();
    const timer = window.setInterval(look, 30_000);
    return () => window.clearInterval(timer);
  }, [state]);
  return {
    state,
    space: spaceAt(state, now),
    save(next: Partial<SpaceState>): boolean {
      try {
        localStorage.setItem(key(userId), JSON.stringify({ ...state, ...next }));
        window.dispatchEvent(new Event(EVENT));
        return true;
      } catch {
        return false;
      }
    },
  };
}
