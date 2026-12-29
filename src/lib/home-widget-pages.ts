import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
export type HomeWidgetPage = { id: string; name: string; archived: boolean };
export type HomeWidgetPages = {
  selected: string;
  pages: HomeWidgetPage[];
  deviceLayouts?: boolean;
};
export const HOME_WIDGET_DEFAULT_PAGE = "default";
export const homeWidgetPagesKey = (userId: string) =>
  scopedStorageKey("alo-home-widget-pages", userId);
export const defaultWidgetPages = (): HomeWidgetPages => ({
  selected: HOME_WIDGET_DEFAULT_PAGE,
  pages: [],
});
export function homeWidgetScope(userId: string, page: string, viewport?: "phone" | "wide") {
  const base =
    page === HOME_WIDGET_DEFAULT_PAGE ? "home:" + userId : "home:" + userId + ":page:" + page;
  return viewport ? base + ":viewport:" + viewport : base;
}
function validPage(page: unknown): page is HomeWidgetPage {
  return (
    !!page &&
    typeof page === "object" &&
    typeof (page as HomeWidgetPage).id === "string" &&
    /^p:[a-z0-9-]+$/.test((page as HomeWidgetPage).id) &&
    typeof (page as HomeWidgetPage).name === "string" &&
    (page as HomeWidgetPage).name.trim().length > 0 &&
    (page as HomeWidgetPage).name.length <= 28 &&
    typeof (page as HomeWidgetPage).archived === "boolean"
  );
}
export function validateWidgetPages(value: unknown): HomeWidgetPages | null {
  if (!value || typeof value !== "object") return null;
  const p = value as HomeWidgetPages;
  if (p.deviceLayouts !== undefined && typeof p.deviceLayouts !== "boolean") return null;
  if (
    !Array.isArray(p.pages) ||
    p.pages.length > 10 ||
    !p.pages.every(validPage) ||
    new Set(p.pages.map((page) => page.id)).size !== p.pages.length ||
    p.pages.filter((page) => !page.archived).length > 4
  )
    return null;
  if (
    p.selected !== HOME_WIDGET_DEFAULT_PAGE &&
    !p.pages.some((page) => page.id === p.selected && !page.archived)
  )
    return null;
  return p;
}
function assertOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
}
export function readWidgetPages(userId: string, epoch: number): HomeWidgetPages {
  assertOwner(userId, epoch);
  const raw = window.localStorage.getItem(homeWidgetPagesKey(userId));
  if (raw === null) return defaultWidgetPages();
  const valid = validateWidgetPages(JSON.parse(raw));
  if (!valid) throw Error("Widget-Seiten nicht lesbar.");
  return valid;
}
export function updateWidgetPages(
  userId: string,
  epoch: number,
  action: (current: HomeWidgetPages) => HomeWidgetPages,
): HomeWidgetPages {
  const current = readWidgetPages(userId, epoch);
  const next = validateWidgetPages(action(current));
  if (!next) throw Error("Widget-Seite ungültig.");
  window.localStorage.setItem(homeWidgetPagesKey(userId), JSON.stringify(next));
  return next;
}
export function createWidgetPage(
  current: HomeWidgetPages,
  name: string,
  id: string,
): HomeWidgetPages {
  const clean = name.trim();
  if (
    !clean ||
    clean.length > 28 ||
    current.pages.some((p) => p.id === id || p.name.toLowerCase() === clean.toLowerCase()) ||
    current.pages.filter((p) => !p.archived).length >= 4 ||
    current.pages.length >= 10
  )
    throw Error("Name doppelt oder Seitenlimit erreicht.");
  return {
    ...current,
    selected: id,
    pages: [...current.pages, { id, name: clean, archived: false }],
  };
}
export function archiveWidgetPage(
  current: HomeWidgetPages,
  id: string,
  archived: boolean,
): HomeWidgetPages {
  if (id === HOME_WIDGET_DEFAULT_PAGE || !current.pages.some((p) => p.id === id))
    throw Error("Seite nicht verfügbar.");
  if (!archived && current.pages.filter((p) => !p.archived).length >= 4)
    throw Error("Maximal fünf aktive Seiten inklusive Standard.");
  return {
    ...current,
    selected: archived && current.selected === id ? HOME_WIDGET_DEFAULT_PAGE : current.selected,
    pages: current.pages.map((p) => (p.id === id ? { ...p, archived } : p)),
  };
}
