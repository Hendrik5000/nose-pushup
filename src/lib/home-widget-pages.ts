import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import {
  dashboardLayoutStorageKey,
  DASHBOARD_ACCOUNT_LOCAL_CHANGE,
  loadLayoutResult,
  saveLayout,
  type WidgetId,
} from "./dashboard-layout";
import {
  HOME_SPACE_TEMPLATES,
  homeSpaceLayout,
  homeSpacePageId,
  type HomeSpaceId,
} from "./home-spaces";
export type HomeWidgetPage = { id: string; name: string; archived: boolean };
export type HomeWidgetPages = {
  selected: string;
  pages: HomeWidgetPage[];
  deviceLayouts?: boolean;
};
export const HOME_WIDGET_DEFAULT_PAGE = "default";
export const HOME_WIDGET_PAGES_EVENT = "alo-home-widget-pages-change";
function notifyWidgetPages(owner: string) {
  try {
    window.dispatchEvent(new Event(HOME_WIDGET_PAGES_EVENT));
    window.dispatchEvent(new CustomEvent(DASHBOARD_ACCOUNT_LOCAL_CHANGE, { detail: { owner } }));
  } catch {
    // The local commit already succeeded; the next read will still see it.
  }
}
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
  notifyWidgetPages(userId);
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

/** Create a new personal page without touching any existing page or its layout.
 * The layout is written first so the page is never selected without its template. */
export function createWidgetSpace(
  userId: string,
  epoch: number,
  templateId: HomeSpaceId,
  pageId: string,
  supportedIds: readonly WidgetId[],
): HomeWidgetPages {
  const current = readWidgetPages(userId, epoch);
  const template = HOME_SPACE_TEMPLATES.find((space) => space.id === templateId);
  if (!template) throw Error("Space-Vorlage nicht verfügbar.");
  const layout = homeSpaceLayout(templateId, supportedIds);
  const next = validateWidgetPages(createWidgetPage(current, template.name, pageId));
  if (!next) throw Error("Widget-Seite ungültig.");
  const scopes = [homeWidgetScope(userId, pageId)];
  if (current.deviceLayouts) {
    scopes.push(homeWidgetScope(userId, pageId, "phone"), homeWidgetScope(userId, pageId, "wide"));
  }
  const storage = window.localStorage;
  // Only the stable built-in Space ID may intentionally adopt an existing
  // shortcut arrangement. Random IDs keep the existing collision protection.
  const adopt = pageId === homeSpacePageId(templateId);
  const existing = scopes.map(
    (scope) => storage.getItem(dashboardLayoutStorageKey(scope)) !== null,
  );
  if (!adopt && existing.some(Boolean)) throw Error("Diese Anordnung ist bereits vorhanden.");
  for (let i = 0; i < scopes.length; i++) {
    if (existing[i] && loadLayoutResult(scopes[i], layout).storageReadFailed)
      throw Error("Eine vorhandene Space-Anordnung ist nicht lesbar.");
  }
  const starter = existing[0] ? loadLayoutResult(scopes[0], layout).layout : layout;
  const created: string[] = [];
  try {
    for (const scope of scopes) {
      assertOwner(userId, epoch);
      if (storage.getItem(dashboardLayoutStorageKey(scope)) !== null) continue;
      if (!saveLayout(starter, scope)) throw Error("Space-Anordnung nicht gespeichert.");
      created.push(dashboardLayoutStorageKey(scope));
    }
    assertOwner(userId, epoch);
    storage.setItem(homeWidgetPagesKey(userId), JSON.stringify(next));
    notifyWidgetPages(userId);
    return next;
  } catch (error) {
    // Roll back only the brand-new keys, never existing layouts or another account.
    for (const key of created) {
      try {
        storage.removeItem(key);
      } catch {
        // Storage can be unavailable; an orphaned layout stays isolated by its unique ID.
      }
    }
    throw error;
  }
}
