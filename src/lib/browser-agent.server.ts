/**
 * Serverseitiger Abruf für Mira-Browser-Use: holt echte Websites ohne CORS-Grenzen,
 * extrahiert Titel, Text, klickbare Links und GET-Suchformulare. Mira kann damit
 * fremde Seiten lesen und bedienen (Links folgen, site-interne Suche).
 * Schutz: nur http/https, private Adressbereiche blockiert (SSRF), Größen- und
 * Zeitlimits. Kein Headless-Browser — Interaktion passiert auf HTTP-Ebene.
 */

export interface BrowserAgentLink {
  href: string;
  text: string;
}

export interface BrowserAgentForm {
  action: string;
  fieldName: string;
}

export interface BrowserAgentPage {
  url: string;
  title: string;
  text: string;
  links: BrowserAgentLink[];
  forms: BrowserAgentForm[];
  frameBlocked?: boolean;
}

const MAX_BYTES = 3_000_000;
const MAX_TEXT_CHARS = 8000;
const MAX_LINKS = 40;
const FETCH_TIMEOUT_MS = 12_000;

const injected: { fetchImpl?: typeof fetch } = {};

export function setBrowserAgentFetchForTests(impl?: typeof fetch) {
  injected.fetchImpl = impl;
}

// The Cloudflare production target has no portable way to pin a DNS-validated IP
// to fetch(). Restrict backend reads to exact, operator-reviewed established public
// sites already present in Alo's navigation (not user-provided domains or suffixes).
// Other websites remain reachable by direct client navigation; no server reader fallback
// may bypass this allowlist. Redirects are rejected regardless of destination.
const TRUSTED_PUBLIC_HOSTS = new Set([
  "de.wikipedia.org",
  "de.m.wikipedia.org",
  "en.wikipedia.org",
  "en.m.wikipedia.org",
  "www.tagesschau.de",
  "www.spiegel.de",
  "www.zeit.de",
  "www.heise.de",
  "github.com",
  "www.reddit.com",
  "news.ycombinator.com",
  "www.youtube.com",
  "google.com",
  "www.google.com",
]);

export function assertPublicHttpUrl(rawUrl: string): URL {
  // Reject ambiguity and credentials even when URL would normalize a host.
  if (
    typeof rawUrl !== "string" ||
    rawUrl.length > 2048 ||
    [...rawUrl].some(
      (char) => char === "\\" || char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127,
    )
  ) {
    throw new Error("Ungültige Adresse.");
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Ungültige Adresse.");
  }
  const authority = /^https:\/\/([^/?#]+)(?:[/?#]|$)/i.exec(rawUrl)?.[1]?.toLowerCase();
  if (
    !authority ||
    (authority !== url.hostname && authority !== url.hostname + ":443") ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw new Error("Serverabruf nur über öffentliche HTTPS-Adressen ohne Zugangsdaten.");
  }
  if (!TRUSTED_PUBLIC_HOSTS.has(url.hostname)) {
    throw new Error(
      "Serverabruf für diese Adresse nicht freigegeben. Öffne die Seite direkt im Browser.",
    );
  }
  url.hash = "";
  return url;
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function absoluteLinkHref(href: string, baseUrl: string): string | null {
  try {
    const url = new URL(href, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function extractBrowserAgentPage(html: string, baseUrl: string): BrowserAgentPage {
  const title = stripHtmlToText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const links: BrowserAgentLink[] = [];
  const seen = new Set<string>();
  const visibleMarkup = html
    .replace(/<!--[^]*?-->/g, " ")
    .replace(/<(script|style|noscript|template)\b[^>]*>[^]*?<\/\1>/gi, " ");
  const anchorPattern = /<a\b[^>]*href=(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(visibleMarkup)) && links.length < MAX_LINKS) {
    const href = absoluteLinkHref(match[1] ?? match[2] ?? match[3] ?? "", baseUrl);
    const text = stripHtmlToText(match[4] ?? "").slice(0, 120);
    if (!href || !text || seen.has(href)) continue;
    seen.add(href);
    links.push({ href, text });
  }

  const forms: BrowserAgentForm[] = [];
  const formPattern = /<form\b[^>]*>/gi;
  while ((match = formPattern.exec(html)) && forms.length < 5) {
    const formTag = match[0];
    const method = formTag.match(/method\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.[1] ?? "get";
    if (method.toLowerCase() !== "get") continue;
    const rawAction = formTag.match(/action\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.[1] ?? "";
    const action = absoluteLinkHref(rawAction || baseUrl, baseUrl);
    if (!action) continue;
    const formHtml = html.slice(match.index, match.index + 4000);
    const fieldNames = Array.from(formHtml.matchAll(/<input\b[^>]*>/gi))
      .map((tag) => tag[0])
      .filter(
        (tag) =>
          /type\s*=\s*(?:"([^"]*)"|'([^']*)')/i.test(tag) === false || /text|search/i.test(tag),
      )
      .map((tag) => tag.match(/name\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.[1])
      .filter((name): name is string => Boolean(name));
    const fieldName = fieldNames[0];
    if (fieldName) forms.push({ action, fieldName });
  }

  return {
    url: baseUrl,
    title,
    text: stripHtmlToText(html).slice(0, MAX_TEXT_CHARS),
    links,
    forms,
  };
}

export function buildFormSearchUrl(form: BrowserAgentForm, query: string): string {
  const url = new URL(form.action);
  url.searchParams.set(form.fieldName, query);
  return url.toString();
}

export function responseBlocksFraming(headers: Headers): boolean {
  const xfo = (headers.get("x-frame-options") ?? "").toLowerCase();
  if (xfo.includes("deny") || xfo.includes("sameorigin")) return true;
  const csp = (headers.get("content-security-policy") ?? "").toLowerCase();
  const ancestors = csp.match(/frame-ancestors([^;]*)/);
  if (ancestors) return !ancestors[1].trim().includes("*");
  return false;
}

export async function fetchBrowserAgentPage(rawUrl: string): Promise<BrowserAgentPage> {
  const url = assertPublicHttpUrl(rawUrl);
  const doFetch = injected.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await doFetch(url.toString(), {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AloBrowser/1.0; +https://alo-web.lovable.app)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
        "Accept-Language": "de-DE,de;q=0.9,en;q=0.6",
      },
      // Never let the HTTP client follow an unverified destination.
      redirect: "manual",
      credentials: "omit",
    });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => undefined);
      throw new Error("Weiterleitungen werden beim Serverabruf nicht automatisch geöffnet.");
    }
    if (res.redirected || (res.url && assertPublicHttpUrl(res.url).href !== url.href)) {
      await res.body?.cancel().catch(() => undefined);
      throw new Error("Nicht bestätigte Serveradresse.");
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      throw new Error(`Die Seite antwortete mit HTTP ${res.status}.`);
    }
    const contentLength = res.headers.get("content-length");
    if (contentLength && Number(contentLength) > MAX_BYTES) {
      await res.body?.cancel().catch(() => undefined);
      throw new Error("Die Seite ist zu groß für den Abruf.");
    }
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Leere Serverantwort.");
    const decoder = new TextDecoder("utf-8");
    let bytes = 0;
    let html = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new Error("Die Seite ist zu groß für den Abruf.");
        }
        html += decoder.decode(value, { stream: true });
      }
      html += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    return {
      ...extractBrowserAgentPage(html, res.url || url.toString()),
      frameBlocked: responseBlocksFraming(res.headers),
    };
  } finally {
    clearTimeout(timer);
  }
}
