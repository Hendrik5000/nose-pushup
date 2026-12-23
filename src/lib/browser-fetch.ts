import { getAloOwnerEpoch } from "./alo-store";
import { browserLinkPolicy } from "./browser-link-privacy";

/**
 * Gemeinsame Netzwerkschicht des Alo-Browsers: alle Proxy-/Reader-Quellen werden
 * parallel geraced (die erste brauchbare Antwort gewinnt) statt nacheinander
 * abgewartet, mit Abort-Timeout, damit ein hängender Dienst die Seite nicht blockiert.
 * Ergebnisse werden kurz im Speicher gecacht, sodass Zurück/Vorwärts und erneute
 * Besuche sofort erscheinen.
 */

export type BrowserFetch = (input: string, init?: RequestInit) => Promise<Response>;

const injected: { fetchImpl?: BrowserFetch } = {};

export function setBrowserFetchForTests(impl?: BrowserFetch) {
  injected.fetchImpl = impl;
}

function impl(): BrowserFetch {
  return injected.fetchImpl ?? ((input, init) => fetch(input, init));
}

export const BROWSER_FETCH_TIMEOUT_MS = 12_000;
export const BROWSER_CACHE_TTL_MS = 10 * 60 * 1000;

export function browserProxyUrls(targetUrl: string): string[] {
  return [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`,
  ];
}

export function browserReaderUrl(targetUrl: string): string {
  return `https://r.jina.ai/${targetUrl}`;
}

/**
 * Erkennt JS-Shell-Seiten (Single-Page-Apps): viele Script-Tags, kaum sichtbarer
 * Text, typische Mount-Punkte wie id="root". Diese Seiten zeigen im iframe nur
 * Weiß — sie gehören direkt in den Reader-Modus.
 */
export function looksLikeJsShell(html: string): boolean {
  const scriptCount = (html.match(/<script\b/gi) ?? []).length;
  if (scriptCount < 3) return false;
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length >= 200) return false;
  return /id\s*=\s*["']?(root|app|__next|__nuxt|mount)["']?/i.test(html) || text.length < 80;
}

// Keep only a small, short-lived, in-memory cache for the current account
// session. An earlier session may finish loading after the account changes.
export const MAX_BROWSER_CACHE_ENTRIES = 24;
export const MAX_BROWSER_CACHE_CHARS = 4_000_000;
const cache = new Map<string, { at: number; html: string; reader: string }>();
let cacheEpoch = -1;
let cachedChars = 0;

function reconcileCacheEpoch() {
  const current = getAloOwnerEpoch();
  if (cacheEpoch !== current) {
    cache.clear();
    cachedChars = 0;
    cacheEpoch = current;
  }
  return current;
}

function removeCacheEntry(targetUrl: string) {
  const entry = cache.get(targetUrl);
  if (!entry) return;
  cachedChars -= entry.html.length + entry.reader.length;
  cache.delete(targetUrl);
}

export function readCachedBrowserPage(
  targetUrl: string,
  requestEpoch = getAloOwnerEpoch(),
): { html: string; reader: string } | undefined {
  if (requestEpoch !== reconcileCacheEpoch()) return undefined;
  const hit = cache.get(targetUrl);
  if (!hit) return undefined;
  if (Date.now() - hit.at > BROWSER_CACHE_TTL_MS) {
    removeCacheEntry(targetUrl);
    return undefined;
  }
  // Update recency but not age (TTL stays tied to the last fetch).
  cache.delete(targetUrl);
  cache.set(targetUrl, hit);
  return { html: hit.html, reader: hit.reader };
}

export function cacheBrowserPage(
  targetUrl: string,
  html: string,
  reader: string,
  requestEpoch = getAloOwnerEpoch(),
) {
  if (requestEpoch !== reconcileCacheEpoch()) return;
  const size = html.length + reader.length;
  if (!size || size > MAX_BROWSER_CACHE_CHARS) return;
  removeCacheEntry(targetUrl);
  const now = Date.now();
  for (const [url, entry] of cache) {
    if (now - entry.at > BROWSER_CACHE_TTL_MS) removeCacheEntry(url);
  }
  while (cache.size >= MAX_BROWSER_CACHE_ENTRIES || cachedChars + size > MAX_BROWSER_CACHE_CHARS) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    removeCacheEntry(oldest);
  }
  cache.set(targetUrl, { at: now, html, reader });
  cachedChars += size;
}

export function clearBrowserPageCacheForTests() {
  cache.clear();
  cachedChars = 0;
  cacheEpoch = getAloOwnerEpoch();
}

/**
 * Race the sources, including response body reading, with bounded timeouts.
 * Stop losing requests rather than leaving them in the background.
 */
export async function fetchFirstUsable(
  urls: string[],
  options: { timeoutMs?: number; minLength?: number; headers?: Record<string, string> } = {},
): Promise<string> {
  const { timeoutMs = BROWSER_FETCH_TIMEOUT_MS, minLength = 1, headers } = options;
  if (urls.length === 0) throw new Error("Keine Quellen angegeben.");

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let failures = 0;
    let lastError: unknown = new Error("Keine Quelle antwortete.");
    const controllers = urls.map(() => new AbortController());
    const fail = (error: unknown) => {
      if (settled) return;
      lastError = error;
      failures += 1;
      if (failures === urls.length) {
        settled = true;
        reject(lastError);
      }
    };
    urls.forEach((url, index) => {
      const controller = controllers[index];
      let finished = false;
      const timer = setTimeout(() => {
        if (finished || settled) return;
        finished = true;
        controller.abort();
        fail(new Error("Zeitlimit für Browserquelle erreicht."));
      }, timeoutMs);
      controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
      // A losing or timed-out source may ignore abort. Its late completion
      // must not win or cause a second failure.
      Promise.resolve()
        .then(() => impl()(url, { signal: controller.signal, headers }))
        .then(async (res) => {
          if (finished || settled) return;
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = (await res.text()).trim();
          if (finished || settled) return;
          if (text.length < minLength) throw new Error("Antwort zu kurz.");
          finished = true;
          settled = true;
          controllers.forEach((other, otherIndex) => {
            if (otherIndex !== index) other.abort();
          });
          resolve(text);
        })
        .catch((error) => {
          if (finished || settled) return;
          finished = true;
          fail(error);
        })
        .finally(() => clearTimeout(timer));
    });
  });
}

export async function fetchBrowserPage(
  targetUrl: string,
): Promise<{ html: string; reader: string }> {
  if (browserLinkPolicy(targetUrl).kind !== "preview") return { html: "", reader: "" };
  const requestEpoch = getAloOwnerEpoch();
  const cached = readCachedBrowserPage(targetUrl, requestEpoch);
  if (cached) return cached;

  const [html, reader] = await Promise.allSettled([
    fetchFirstUsable(browserProxyUrls(targetUrl), { minLength: 200 }),
    fetchFirstUsable([browserReaderUrl(targetUrl)], {
      minLength: 40,
      headers: { Accept: "text/plain" },
    }),
  ]);

  const htmlText = html.status === "fulfilled" ? html.value : "";
  const readerText = reader.status === "fulfilled" ? reader.value : "";
  if (requestEpoch !== getAloOwnerEpoch()) return { html: "", reader: "" };
  if (htmlText || readerText) cacheBrowserPage(targetUrl, htmlText, readerText, requestEpoch);
  return { html: htmlText, reader: readerText };
}
