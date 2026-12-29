export type TikTokLink = { url: string; videoId: string | null };

const TIKTOK_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
  "pro.tiktok.com",
  "lite.tiktok.com",
]);
const SHORT_HOSTS = new Set([
  "vm.tiktok.com",
  "vt.tiktok.com",
  "pro.tiktok.com",
  "lite.tiktok.com",
]);
const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
const TRAILING_PUNCT_RE = /[.,;:!?)\]]+$/;
const VALID_ID = /^\d{6,25}$/;

/** Accept only actual TikTok post or share-link paths, never arbitrary hostnames. */
export function parseTikTokLink(raw: string): TikTokLink | null {
  if (raw.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    !TIKTOK_HOSTS.has(url.hostname) ||
    url.username ||
    url.password ||
    url.port
  )
    return null;

  const id =
    // Share links often redirect to an address without a name: /@/video/123.
    /^\/@[^/]*\/(?:video|photo)\/(\d{6,25})\/?$/.exec(url.pathname)?.[1] ??
    /^\/v\/(\d{6,25})(?:\.html)?\/?$/.exec(url.pathname)?.[1] ??
    /^\/(?:player\/v1|embed\/v2)\/(\d{6,25})\/?$/.exec(url.pathname)?.[1] ??
    null;
  const isShort =
    /^\/t\/[\w-]{2,100}\/?$/.test(url.pathname) ||
    (SHORT_HOSTS.has(url.hostname) && /^\/[\w-]{2,100}\/?$/.test(url.pathname));
  if (!id && !isShort) return null;
  // Share tracking parameters and fragments are not sent to the player or resolver.
  url.protocol = "https:";
  url.search = "";
  url.hash = "";
  return { url: url.toString(), videoId: id };
}

/** Deduplicate post IDs and exact share links without changing the order. */
export function extractTikTokLinks(content: string): TikTokLink[] {
  if (!content) return [];
  const seen = new Set<string>();
  const links: TikTokLink[] = [];
  for (const match of content.matchAll(URL_RE)) {
    const link = parseTikTokLink(match[0].replace(TRAILING_PUNCT_RE, ""));
    if (!link) continue;
    const key = link.videoId ? "post:" + link.videoId : link.url;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(link);
  }
  return links;
}

export function onlyTikTokLinks(content: string): boolean {
  if (!extractTikTokLinks(content).length) return false;
  return !content
    .replace(URL_RE, (raw) => (parseTikTokLink(raw.replace(TRAILING_PUNCT_RE, "")) ? "" : raw))
    .replace(/[\s.,;:!?()[\]]/g, "");
}

/** Documented native player; no injected script, autoplay or cropped controls. */
export function tiktokEmbedSrc(videoId: string): string {
  if (!VALID_ID.test(videoId)) throw new Error("Ungültige TikTok-ID");
  return `https://www.tiktok.com/player/v1/${videoId}?autoplay=0&controls=1&description=1&music_info=1`;
}

export function tiktokOEmbedUrl(url: string): string {
  return `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
}

/** Read only an ID from known metadata fields, never execute provider HTML. */
export function videoIdFromOEmbed(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return null;
  const meta = value as Record<string, unknown>;
  if (typeof meta.embed_product_id === "string" && VALID_ID.test(meta.embed_product_id))
    return meta.embed_product_id;
  if (typeof meta.html !== "string") return null;
  return (
    /https:\/\/www\.tiktok\.com\/(?:player\/v1|embed\/v2)\/(\d{6,25})(?=[?"/'&\s<]|$)/.exec(
      meta.html,
    )?.[1] ?? null
  );
}
