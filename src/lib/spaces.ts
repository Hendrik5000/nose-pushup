import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import type { AloToolId } from "./alo-tools";
import type { LayoutItem } from "./dashboard-layout";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "./alo-store";
import {
  applySpaceStatePatch,
  parseSpaces,
  spaceAt,
  type SpaceId,
  type SpaceStatePatch,
} from "./space-schedule";
import {
  getAccountPreferenceStatus,
  saveAccountPreference,
  subscribeAccountPreference,
} from "./account-preferences-sync";

import { HOME_SPACE_TEMPLATES, homeSpacePageId, linkedHomeSpacePage } from "./home-spaces";
import {
  defaultWidgetPages,
  homeWidgetPagesKey,
  homeWidgetScope,
  HOME_WIDGET_PAGES_EVENT,
  validateWidgetPages,
  type HomeWidgetPages,
} from "./home-widget-pages";

export { SPACE_IDS, DEFAULT_SPACES, isSpace, parseSpaces, spaceAt } from "./space-schedule";
export type { SpaceId, SpaceState } from "./space-schedule";

type Shortcut = { label: string } & (
  { to: "/training" | "/games" | "/alarm" | "/health" | "/ai" | "/battle" } | { tool: AloToolId }
);
const templateLayout = (id: SpaceId): readonly LayoutItem[] =>
  HOME_SPACE_TEMPLATES.find((item) => item.id === id)!.layout;
export const SPACES: Record<
  SpaceId,
  { name: string; line: string; sky: string; layout: readonly LayoutItem[]; shortcuts: Shortcut[] }
> = {
  school: {
    name: "Schule",
    line: "Stundenplan und Aufgaben zuerst",
    sky: "/home-backgrounds/dawn.svg",
    layout: templateLayout("school"),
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
    layout: templateLayout("gym"),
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
    layout: templateLayout("gaming"),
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
    layout: templateLayout("night"),
    shortcuts: [
      { label: "Wecker", to: "/alarm" },
      { label: "Tagebuch", tool: "diary" },
      { label: "Schlaf", to: "/health" },
    ],
  },
};

/** Existing named template pages and switches are two entrances to the same layout. */
export const spaceScope = (
  userId: string,
  id: SpaceId,
  pages: HomeWidgetPages = defaultWidgetPages(),
  viewport?: "phone" | "wide",
) =>
  homeWidgetScope(
    userId,
    linkedHomeSpacePage(pages, id)?.id ?? homeSpacePageId(id),
    pages.deviceLayouts ? viewport : undefined,
  );

const EVENT = "alo-spaces";
const key = (userId: string) => scopedStorageKey("alo-spaces-v1", userId);
const listen = (change: () => void) => {
  window.addEventListener(EVENT, change);
  window.addEventListener(HOME_WIDGET_PAGES_EVENT, change);
  window.addEventListener("storage", change);
  const unsubscribeOwner = subscribeAloOwner(change);
  return () => {
    window.removeEventListener(EVENT, change);
    window.removeEventListener(HOME_WIDGET_PAGES_EVENT, change);
    window.removeEventListener("storage", change);
    unsubscribeOwner();
  };
};
export function useSpaces(userId: string) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const read = () => {
    if (getAloOwner() !== userId) return null;
    try {
      return localStorage.getItem(key(userId));
    } catch {
      return null;
    }
  };
  const raw = useSyncExternalStore(listen, read, () => null);
  const state = useMemo(() => parseSpaces(raw), [raw]);
  const sync = useSyncExternalStore(
    (change) => subscribeAccountPreference(userId, "space-schedule", change, true),
    () => getAccountPreferenceStatus(userId, "space-schedule"),
    () => "local" as const,
  );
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
    sync,
    stored: raw !== null,
    space: spaceAt(state, now),
    save(next: SpaceStatePatch): boolean {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return false;
      try {
        const value = applySpaceStatePatch(parseSpaces(read()), next);
        return value !== null && saveAccountPreference(userId, "space-schedule", value);
      } catch {
        return false;
      }
    },
  };
}

/** Recover the already saved personal page (and viewport preference) without modifying it. */
export function useSpaceDashboardScope(userId: string, space: SpaceId | null) {
  const raw = useSyncExternalStore(
    listen,
    () => {
      if (getAloOwner() !== userId) return null;
      try {
        return localStorage.getItem(homeWidgetPagesKey(userId));
      } catch {
        return null;
      }
    },
    () => null,
  );
  const pages = useMemo(() => {
    try {
      return validateWidgetPages(JSON.parse(raw ?? "null")) ?? defaultWidgetPages();
    } catch {
      return defaultWidgetPages();
    }
  }, [raw]);
  const [viewport, setViewport] = useState<"phone" | "wide">("phone");
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setViewport(query.matches ? "wide" : "phone");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return space ? spaceScope(userId, space, pages, viewport) : undefined;
}
