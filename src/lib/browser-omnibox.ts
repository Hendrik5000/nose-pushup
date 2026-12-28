import { browserPlaceKey, type BrowserExtrasStore, type BrowserPlace } from "./browser-extras";

export type BrowserSuggestion = BrowserPlace & {
  source: "tab" | "bookmark" | "reading" | "visit";
  /** Nur für offene Tabs. */
  tabId?: string;
};

export const MAX_BROWSER_SUGGESTIONS = 6;

export function browserHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Adresse zum Lesen: ohne https und ohne Schrägstrich am Ende. */
export function browserAddressLabel(url: string): string {
  let label = url.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/$/, "");
  try {
    label = decodeURI(label);
  } catch {
    /* Nicht lesbar kodiert: unverändert zeigen. */
  }
  return label;
}

/** Titel aus dem HTML einer geladenen Seite. Der Parser führt nichts aus. */
export function browserPageTitle(html: string): string {
  const raw = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  if (!raw.trim()) return "";
  const text =
    typeof DOMParser === "undefined"
      ? raw
      : new DOMParser().parseFromString(`<title>${raw}</title>`, "text/html").title;
  return text.replace(/\s+/g, " ").trim().slice(0, 120);
}

/** Der Reader-Dienst nennt den Titel in der ersten Zeile. */
export function browserReaderTitle(reader: string): string {
  return (
    reader
      .match(/^Title:\s*(.+)$/m)?.[1]
      ?.trim()
      .slice(0, 120) ?? ""
  );
}

/** Nur der Text der Seite, ohne die Kopfzeilen des Reader-Dienstes. */
export function browserReaderBody(reader: string): string {
  const start = reader.search(/^Markdown Content:\s*$/m);
  return start < 0 ? reader : reader.slice(reader.indexOf("\n", start) + 1).trim();
}

const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

function matchScore(query: string, place: BrowserPlace): number {
  const title = fold(place.title);
  const address = place.kind === "url" ? fold(browserAddressLabel(place.value)) : "";
  if (address.startsWith(query)) return 5;
  if (title.startsWith(query)) return 4;
  if (title.split(/[\s\-–|:/]+/).some((word) => word.startsWith(query))) return 3;
  if (title.includes(query)) return 2;
  return address.includes(query) ? 1 : 0;
}

/**
 * Vorschläge beim Tippen, ausschließlich aus dem, was auf diesem Gerät liegt.
 * Ohne Eingabe: die zuletzt besuchten Ziele.
 */
export function browserSuggestions(
  input: string,
  store: BrowserExtrasStore,
  tabs: (BrowserPlace & { id: string })[],
  limit = MAX_BROWSER_SUGGESTIONS,
): BrowserSuggestion[] {
  const query = fold(input.trim()).replace(/^https?:\/\/(?:www\.)?/, "");
  const all: BrowserSuggestion[] = [
    ...tabs.map(({ id, ...tab }) => ({ ...tab, source: "tab" as const, tabId: id })),
    ...store.bookmarks.map((item) => ({
      kind: "url" as const,
      value: item.url,
      title: item.title,
      source: "bookmark" as const,
    })),
    ...store.readingList.map((item) => ({
      kind: "url" as const,
      value: item.url,
      title: item.title,
      source: "reading" as const,
    })),
    ...(store.visits ?? []).map(({ kind, value, title }) => ({
      kind,
      value,
      title,
      source: "visit" as const,
    })),
  ];
  const often = new Map((store.visits ?? []).map((v) => [browserPlaceKey(v), v.count]));
  const ranked = query
    ? all
        .map((item, index) => ({ item, index, score: matchScore(query, item) }))
        .filter((entry) => entry.score > 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            (often.get(browserPlaceKey(b.item)) ?? 0) - (often.get(browserPlaceKey(a.item)) ?? 0) ||
            a.index - b.index,
        )
        .map((entry) => entry.item)
    : all.filter((item) => item.source === "visit");
  const seen = new Set<string>();
  return ranked
    .filter((item) => {
      const key = browserPlaceKey(item);
      return !seen.has(key) && Boolean(seen.add(key));
    })
    .slice(0, limit);
}

/** Erkennt eine Suchmaschinen-Startseite, die sich nicht einbetten lässt. */
const SEARCH_ENGINE =
  /^https?:\/\/(?:www\.)?((?:google\.(?:com|de|at|ch))|bing\.com|duckduckgo\.com|yahoo\.com)\/?$/i;
export function browserSearchEngine(url: string): string | null {
  return url.match(SEARCH_ENGINE)?.[1]?.toLowerCase() ?? null;
}

/** Farbton einer Seite, immer gleich für dieselbe Adresse. Alo lädt keine fremden Symbole. */
export function browserSiteHue(host: string): number {
  let hash = 0;
  for (const char of host) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

/** Kurzer Textausschnitt für die Tab-Übersicht. */
export function browserExcerpt(html: string, reader: string): string {
  const text = reader
    ? browserReaderBody(reader).replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    : html
        .replace(/<(script|style|head|noscript)\b[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ");
  return text
    .replace(/[#*_>`|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

export type ReaderInline = { text: string; href?: string };
export type ReaderBlock =
  { kind: "heading" | "text"; parts: ReaderInline[] } | { kind: "list"; items: ReaderInline[][] };

function readerInline(line: string): ReaderInline[] {
  const parts: ReaderInline[] = [];
  let at = 0;
  const clean = (text: string) => text.replace(/\*\*|__|`/g, "");
  for (const link of line.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)[^)]*\)/g)) {
    if (link.index > at) parts.push({ text: clean(line.slice(at, link.index)) });
    parts.push({ text: clean(link[1]), href: link[2] });
    at = link.index + link[0].length;
  }
  if (at < line.length) parts.push({ text: clean(line.slice(at)) });
  return parts.filter((part) => part.text.trim() || parts.length > 1);
}

/** Text des Reader-Dienstes als Überschriften, Absätze und Listen, ohne Bilder und Zeichenreste. */
export function browserReaderBlocks(reader: string): ReaderBlock[] {
  const blocks: ReaderBlock[] = [];
  const lines = browserReaderBody(reader)
    .replace(/\[?!\[[^\]]*\]\([^)]*\)(?:\]\([^)]*\))?/g, "")
    .split("\n");
  let paragraph: string[] = [];
  const flush = () => {
    const parts = readerInline(paragraph.join(" ").trim());
    if (parts.length) blocks.push({ kind: "text", parts });
    paragraph = [];
  };
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    const item = line.match(/^(?:[-*+]|\d+[.)])\s+(.+)$/);
    if (!line || /^[-=*_]{3,}$/.test(line)) {
      // „Titel“ über einer Linie aus ==== oder ---- ist eine Überschrift.
      const underlined = /^[-=]{3,}$/.test(line) && paragraph.length === 1 && lines[index - 1];
      if (underlined) {
        blocks.push({ kind: "heading", parts: readerInline(paragraph[0]) });
        paragraph = [];
      } else flush();
    } else if (heading) {
      flush();
      blocks.push({ kind: "heading", parts: readerInline(heading[1]) });
    } else if (item) {
      flush();
      const parts = readerInline(item[1]);
      const last = blocks.at(-1);
      if (!parts.length) continue;
      if (last?.kind === "list") last.items.push(parts);
      else blocks.push({ kind: "list", items: [parts] });
    } else paragraph.push(line);
  }
  flush();
  return blocks;
}
