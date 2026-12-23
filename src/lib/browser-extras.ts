/**
 * Alo 1.218 + 1.219: Browser-Lesezeichen und Leseliste (gerätelokal).
 * Nur echte, geöffnete URLs werden gespeichert - keine Vorschläge.
 */

export type BrowserItem = {
  id: string;
  url: string;
  title: string; // max. 120 Zeichen
  addedAt: string; // ISO
};

export type BrowserExtrasStore = {
  bookmarks: BrowserItem[];
  readingList: BrowserItem[];
  /** Alo 1.238: optionale Startseite (nur http(s)); fehlt = Alo-Startseite. */
  startUrl?: string;
};

export const MAX_BROWSER_ITEMS = 40;
export const MAX_BROWSER_TITLE = 120;
export const MAX_BROWSER_START_URL = 500;
export const MAX_BROWSER_ITEM_URL = 8192;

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

/**
 * Alo 1.238: Startseite setzen oder lüschen (leerer String löscht).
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
