/**
 * Alo 1.218 + 1.219: Browser-Favoriten und Leseliste (gerätelokal).
 * Nur echte, geöffnete URLs werden gespeichert - keine Vorschläge.
 * Verlauf und offene Tabs liegen im selben Eintrag und gehören damit ebenfalls
 * zu genau einem Konto. Private Links kommen dort nie hinein.
 */
import {
  browserLinkPolicy,
  containsPrivateBrowserAddress,
  looksLikeBrowserAddress,
} from "./browser-link-privacy";

export type BrowserItem = {
  id: string;
  url: string;
  title: string; // max. 120 Zeichen
  addedAt: string; // ISO
};

/** Ein Ziel im Browser: eine Seite oder eine Websuche. */
export type BrowserPlace = { kind: "url" | "search"; value: string; title: string };
export type BrowserVisit = BrowserPlace & { at: string; count: number };

export type BrowserExtrasStore = {
  bookmarks: BrowserItem[];
  readingList: BrowserItem[];
  /** Neueste zuerst, jedes Ziel einmal. */
  visits?: BrowserVisit[];
  /** Nur gesetzt, wenn der Verlauf ausgeschaltet ist. */
  visitsOff?: true;
  /** Offene Tabs beim letzten Verlassen des Browsers. */
  tabs?: BrowserPlace[];
  activeTab?: number;
  /** Alo 1.238: optionale Startseite (nur http(s)); fehlt = Alo-Startseite. */
  startUrl?: string;
};

export const MAX_BROWSER_ITEMS = 40;
export const MAX_BROWSER_TITLE = 120;
export const MAX_BROWSER_START_URL = 500;
export const MAX_BROWSER_ITEM_URL = 8192;
export const MAX_BROWSER_VISITS = 200;
export const MAX_BROWSER_TABS = 30;
/** Längere Adressen würden den Gerätespeicher füllen. */
export const MAX_BROWSER_PLACE = 2048;

export function emptyBrowserExtras(): BrowserExtrasStore {
  return { bookmarks: [], readingList: [] };
}

function isValidHttpUrl(raw: string): boolean {
  if (!raw || raw.length > MAX_BROWSER_ITEM_URL) return false;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 32 || code === 127) return false;
  }
  try {
    const u = new URL(raw);
    return (u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Was Verlauf und Tabs behalten dürfen: öffentliche Seiten und Suchen ohne privaten Link. */
function keepablePlace(raw: unknown): BrowserPlace | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { kind, value, title } = raw as Partial<BrowserPlace>;
  if (typeof value !== "string" || !value.trim() || value.length > MAX_BROWSER_PLACE) return null;
  if (kind === "url") {
    if (!isValidHttpUrl(value) || browserLinkPolicy(value).kind !== "preview") return null;
  } else if (kind === "search") {
    if (looksLikeBrowserAddress(value) || containsPrivateBrowserAddress(value)) return null;
  } else return null;
  return {
    kind,
    value,
    title: (typeof title === "string" && title.trim() ? title.trim() : value).slice(
      0,
      MAX_BROWSER_TITLE,
    ),
  };
}

export function normalizeBrowserExtras(raw: unknown): BrowserExtrasStore {
  const store = emptyBrowserExtras();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<BrowserExtrasStore>;
  const take = (list: unknown): BrowserItem[] => {
    const out: BrowserItem[] = [];
    if (!Array.isArray(list)) return out;
    for (const item of list) {
      if (typeof item !== "object" || item === null) continue;
      const b = item as Partial<BrowserItem>;
      if (typeof b.id !== "string" || typeof b.url !== "string") continue;
      if (!isValidHttpUrl(b.url)) continue;
      out.push({
        id: b.id,
        url: b.url,
        title:
          typeof b.title === "string"
            ? b.title.slice(0, MAX_BROWSER_TITLE)
            : b.url.slice(0, MAX_BROWSER_TITLE),
        addedAt: typeof b.addedAt === "string" ? b.addedAt : "",
      });
      if (out.length >= MAX_BROWSER_ITEMS) break;
    }
    return out;
  };
  store.bookmarks = take(candidate.bookmarks);
  store.readingList = take(candidate.readingList);
  if (
    typeof candidate.startUrl === "string" &&
    candidate.startUrl.length <= MAX_BROWSER_START_URL &&
    isValidHttpUrl(candidate.startUrl)
  ) {
    store.startUrl = candidate.startUrl;
  }
  if (candidate.visitsOff === true) store.visitsOff = true;
  else if (Array.isArray(candidate.visits)) {
    const visits: BrowserVisit[] = [];
    for (const row of candidate.visits as Partial<BrowserVisit>[]) {
      const place = keepablePlace(row);
      if (!place || typeof row.at !== "string" || !Number.isFinite(Date.parse(row.at))) continue;
      const count = Number.isInteger(row.count) ? Math.max(1, Number(row.count)) : 1;
      visits.push({ ...place, at: row.at, count });
      if (visits.length >= MAX_BROWSER_VISITS) break;
    }
    if (visits.length) store.visits = visits;
  }
  if (Array.isArray(candidate.tabs)) {
    const tabs = candidate.tabs.map(keepablePlace).filter((tab) => tab !== null);
    if (tabs.length) {
      store.tabs = tabs.slice(0, MAX_BROWSER_TABS);
      const active = Number.isInteger(candidate.activeTab) ? Number(candidate.activeTab) : 0;
      store.activeTab = active >= 0 && active < store.tabs.length ? active : 0;
    }
  }
  return store;
}

function upsert(
  list: BrowserItem[],
  item: Omit<BrowserItem, "addedAt">,
  now: Date,
): BrowserItem[] | string {
  if (!isValidHttpUrl(item.url)) return "Ungültige URL";
  if (list.some((b) => b.url === item.url)) return "Bereits gespeichert";
  if (list.length >= MAX_BROWSER_ITEMS) return `Maximal ${MAX_BROWSER_ITEMS} Einträge`;
  const next: BrowserItem[] = [
    ...list,
    {
      id: item.id,
      url: item.url,
      title: item.title.slice(0, MAX_BROWSER_TITLE) || item.url.slice(0, MAX_BROWSER_TITLE),
      addedAt: now.toISOString(),
    },
  ];
  return next;
}

export function addBookmark(
  store: BrowserExtrasStore,
  url: string,
  title: string,
  id: string,
  now: Date = new Date(),
): BrowserExtrasStore | string {
  const next = upsert(store.bookmarks, { id, url, title }, now);
  if (typeof next === "string") return next;
  return { ...store, bookmarks: next };
}

export function addToReadingList(
  store: BrowserExtrasStore,
  url: string,
  title: string,
  id: string,
  now: Date = new Date(),
): BrowserExtrasStore | string {
  const next = upsert(store.readingList, { id, url, title }, now);
  if (typeof next === "string") return next;
  return { ...store, readingList: next };
}

/** What was saved while its page was still loading only knew the address; now it gets its name. */
export function nameSavedPage(
  store: BrowserExtrasStore,
  url: string,
  before: string,
  title: string,
): BrowserExtrasStore {
  const name = title.slice(0, MAX_BROWSER_TITLE);
  const waits = (item: BrowserItem) => item.url === url && item.title === before;
  if (!name || name === before || ![...store.bookmarks, ...store.readingList].some(waits))
    return store;
  const named = (item: BrowserItem) => (waits(item) ? { ...item, title: name } : item);
  return {
    ...store,
    bookmarks: store.bookmarks.map(named),
    readingList: store.readingList.map(named),
  };
}

export function removeBookmark(store: BrowserExtrasStore, id: string): BrowserExtrasStore {
  return {
    ...store,
    bookmarks: store.bookmarks.filter((b) => b.id !== id),
    readingList: store.readingList,
  };
}

export function removeReadingItem(store: BrowserExtrasStore, id: string): BrowserExtrasStore {
  return {
    ...store,
    bookmarks: store.bookmarks,
    readingList: store.readingList.filter((b) => b.id !== id),
  };
}

export function isBookmarked(store: BrowserExtrasStore, url: string): boolean {
  return store.bookmarks.some((b) => b.url === url);
}

/** "tagesschau.de" und "https://www.tagesschau.de/" sind für Menschen derselbe Ort. */
export const browserPlaceKey = ({ kind, value }: Pick<BrowserPlace, "kind" | "value">) =>
  kind === "url" ? value.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/$/, "") : `? ${value}`;
const samePlace = (a: BrowserPlace, b: BrowserPlace) => browserPlaceKey(a) === browserPlaceKey(b);

/** Merkt einen Besuch. Private Links und ein ausgeschalteter Verlauf ändern nichts. */
export function recordBrowserVisit(
  store: BrowserExtrasStore,
  raw: BrowserPlace,
  now: Date = new Date(),
): BrowserExtrasStore {
  const place = keepablePlace(raw);
  if (!place || store.visitsOff) return store;
  const known = store.visits ?? [];
  const earlier = known.find((visit) => samePlace(visit, place));
  return {
    ...store,
    visits: [
      { ...place, at: now.toISOString(), count: (earlier?.count ?? 0) + 1 },
      ...known.filter((visit) => visit !== earlier),
    ].slice(0, MAX_BROWSER_VISITS),
  };
}

/**
 * A navigation can publish HTML, reader text and its final metadata at different
 * times. Save the first real visible result exactly once, even if the user
 * leaves before another service responds. Later results may still name a
 * bookmark saved during loading, but never recreate deleted history or count
 * another visit. A stale navigation cannot write anything.
 */
export function createBrowserVisitCommit(
  url: string,
  initialTitle: string,
  pushHistory: boolean,
  isCurrent: () => boolean,
) {
  let attempted = false;
  return (store: BrowserExtrasStore, title: string, now: Date = new Date()): BrowserExtrasStore => {
    if (!isCurrent()) return store;
    const named = nameSavedPage(store, url, initialTitle, title);
    if (!pushHistory || attempted) return named;
    attempted = true;
    return recordBrowserVisit(named, { kind: "url", value: url, title }, now);
  };
}

export function removeBrowserVisit(
  store: BrowserExtrasStore,
  place: BrowserPlace,
): BrowserExtrasStore {
  return { ...store, visits: store.visits?.filter((visit) => !samePlace(visit, place)) };
}

export function clearBrowserVisits(store: BrowserExtrasStore): BrowserExtrasStore {
  const next = { ...store };
  delete next.visits;
  return next;
}

/** Ausschalten löscht auch, was bisher gemerkt wurde. */
export function setBrowserVisitsOff(store: BrowserExtrasStore, off: boolean): BrowserExtrasStore {
  if (off) return { ...clearBrowserVisits(store), visitsOff: true };
  const next = { ...store };
  delete next.visitsOff;
  return next;
}

/** Behält die offenen Tabs. Leere und private Tabs werden ausgelassen. */
export function saveBrowserTabs(
  store: BrowserExtrasStore,
  open: (BrowserPlace | null)[],
  active: number,
): BrowserExtrasStore {
  const next = { ...store };
  delete next.tabs;
  delete next.activeTab;
  const kept = open
    .map((place, index) => ({ place: keepablePlace(place), index }))
    .filter((tab): tab is { place: BrowserPlace; index: number } => tab.place !== null)
    .slice(-MAX_BROWSER_TABS);
  if (!kept.length) return next;
  const position = kept.findIndex((tab) => tab.index >= active);
  return {
    ...next,
    tabs: kept.map((tab) => tab.place),
    activeTab: position < 0 ? kept.length - 1 : position,
  };
}

/** Verlauf nach Tagen, neueste zuerst. */
export function browserVisitDays(
  visits: BrowserVisit[],
  now: Date = new Date(),
): { label: string; visits: BrowserVisit[] }[] {
  const dayOf = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const today = dayOf(now);
  const yesterday = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const days: { day: number; label: string; visits: BrowserVisit[] }[] = [];
  for (const visit of visits) {
    const at = new Date(visit.at);
    const day = dayOf(at);
    const known = days.find((entry) => entry.day === day);
    if (known) known.visits.push(visit);
    else
      days.push({
        day,
        label:
          day === today
            ? "Heute"
            : day === yesterday
              ? "Gestern"
              : at.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" }),
        visits: [visit],
      });
  }
  return days.map(({ label, visits }) => ({ label, visits }));
}

/**
 * Alo 1.238: Startseite setzen oder löschen (leerer String löscht).
 * Ehrliche Validierung: nur echte http(s)-URLs, sonst Fehler-String.
 */
export function setBrowserStartUrl(
  store: BrowserExtrasStore,
  raw: string,
): BrowserExtrasStore | string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (trimmed === "") {
    const next: BrowserExtrasStore = { ...store };
    delete next.startUrl;
    return next;
  }
  if (!isValidHttpUrl(trimmed) || trimmed.length > MAX_BROWSER_START_URL) {
    return "Ungültige URL (nur http(s)-Adressen)";
  }
  return { ...store, startUrl: trimmed };
}
