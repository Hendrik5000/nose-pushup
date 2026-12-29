import { parseTikTokLink, type TikTokLink } from "./link-embeds";
import { parseImageLink, type NexusImageLink } from "./nexus-image-links";

export type ExternalVideoLink = {
  provider: "youtube" | "vimeo";
  id: string;
  url: string;
  portrait: boolean;
  startSeconds?: number;
};

export type NexusEmbed =
  { provider: "tiktok"; link: TikTokLink } | ExternalVideoLink | NexusImageLink;

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
const TRAILING_PUNCT_RE = /[.,;:!?)\]]+$/;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{1,15}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const YOUTUBE_PLAYER_HOSTS = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);

function parseStartTime(value: string | null): number | undefined {
  if (!value) return undefined;
  const match = /^(?:(\d{1,4})h)?(?:(\d{1,5})m)?(?:(\d{1,6})s)?$/.exec(value);
  const seconds = /^\d{1,7}$/.test(value)
    ? Number(value)
    : match
      ? Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
      : 0;
  return seconds > 0 && seconds <= 86400 ? seconds : undefined;
}

export function parseExternalVideo(raw: string): ExternalVideoLink | null {
  if (raw.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port)
    return null;

  if (
    YOUTUBE_HOSTS.has(url.hostname) ||
    YOUTUBE_PLAYER_HOSTS.has(url.hostname) ||
    url.hostname === "youtu.be"
  ) {
    const portrait = /^\/shorts\//.test(url.pathname);
    const id =
      url.hostname === "youtu.be"
        ? /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1]
        : YOUTUBE_HOSTS.has(url.hostname) && url.pathname === "/watch"
          ? url.searchParams.get("v")
          : (YOUTUBE_PLAYER_HOSTS.has(url.hostname)
              ? /^\/embed\/([\w-]{11})\/?$/
              : /^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/
            ).exec(url.pathname)?.[1];

    if (!id || !YOUTUBE_ID.test(id)) return null;
    const startSeconds = parseStartTime(url.searchParams.get("t") ?? url.searchParams.get("start"));
    const canonical = portrait
      ? `https://www.youtube.com/shorts/${id}`
      : `https://www.youtube.com/watch?v=${id}`;
    return {
      provider: "youtube",
      id,
      portrait,
      url: startSeconds ? canonical + (portrait ? "?" : "&") + `t=${startSeconds}` : canonical,
      ...(startSeconds ? { startSeconds } : {}),
    };
  }

  const id =
    url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com"
      ? /^\/(\d{1,15})\/?$/.exec(url.pathname)?.[1]
      : url.hostname === "player.vimeo.com"
        ? /^\/video\/(\d{1,15})\/?$/.exec(url.pathname)?.[1]
        : undefined;
  // Unlisted/private links may need an access hash; retain those as normal text.
  if (!id || !VIMEO_ID.test(id) || url.searchParams.has("h")) return null;
  return { provider: "vimeo", id, portrait: false, url: `https://vimeo.com/${id}` };
}

function parseNexusEmbed(raw: string): NexusEmbed | null {
  const clean = raw.replace(TRAILING_PUNCT_RE, "");
  const tiktok = parseTikTokLink(clean);
  if (tiktok) return { provider: "tiktok", link: tiktok };
  return parseExternalVideo(clean) ?? parseImageLink(clean);
}

export function extractNexusEmbeds(content: string): NexusEmbed[] {
  if (!content) return [];
  const seen = new Set<string>();
  const result: NexusEmbed[] = [];
  for (const match of content.matchAll(URL_RE)) {
    const embed = parseNexusEmbed(match[0]);
    if (!embed) continue;
    const key =
      embed.provider === "tiktok"
        ? `tiktok:${embed.link.videoId ?? embed.link.url}`
        : embed.provider === "image"
          ? `image:${embed.src}`
          : `${embed.provider}:${embed.id}:${embed.startSeconds ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(embed);
  }
  return result;
}

export function onlyNexusEmbedLinks(content: string): boolean {
  if (!extractNexusEmbeds(content).length) return false;
  return !content
    .replace(URL_RE, (raw) => (parseNexusEmbed(raw) ? "" : raw))
    .replace(/[\s.,;:!?()[\]]/g, "");
}

/** `play` is only for a player the person has just asked for with a tap. */
export function externalVideoPlayer(link: ExternalVideoLink, play = false): string {
  const autoplay = play ? 1 : 0;
  if (link.provider === "youtube" && YOUTUBE_ID.test(link.id)) {
    const start = link.startSeconds;
    const time =
      start && Number.isInteger(start) && start > 0 && start <= 86400 ? `&start=${start}` : "";
    return `https://www.youtube-nocookie.com/embed/${link.id}?autoplay=${autoplay}&playsinline=1&controls=1${time}`;
  }
  if (link.provider === "vimeo" && VIMEO_ID.test(link.id))
    return `https://player.vimeo.com/video/${link.id}?autoplay=${autoplay}&dnt=1`;
  throw new Error("Ungültiges Video");
}
