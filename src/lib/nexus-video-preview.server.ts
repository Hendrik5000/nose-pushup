import { parseTikTokLink, tiktokOEmbedUrl, videoIdFromOEmbed } from "./link-embeds";
import { parseExternalVideo } from "./nexus-video-embeds";
import { readCapped, resolveTikTokPostId } from "./tiktok-preview.server";

export type NexusVideoPreview = {
  videoId: string;
  title: string;
  author: string;
  /** The cover as a data URL, so the reader's browser does not contact the provider yet. */
  poster: string | null;
};

const POSTER_LIMIT = 600_000;
const POSTER_HOSTS =
  /^(?:[a-z0-9-]+\.)+(?:tiktokcdn(?:-[a-z]{2,4})?\.com|ytimg\.com|vimeocdn\.com)$/;
const POSTER_TYPES = /^image\/(?:jpeg|png|webp)$/;

const line = (value: unknown, limit: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "";

type Load = (url: string) => Promise<Response>;

async function readMeta(url: string, load: Load): Promise<Record<string, unknown> | null> {
  try {
    const response = await load(url);
    if (!response.ok) return null;
    const body = await readCapped(response, 65536);
    const meta: unknown = body && JSON.parse(new TextDecoder().decode(body));
    return meta && typeof meta === "object" ? (meta as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function readPoster(raw: unknown, load: Load): Promise<string | null> {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.port || url.username || !POSTER_HOSTS.test(url.hostname))
      return null;
    const response = await load(url.toString());
    const type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!response.ok || !POSTER_TYPES.test(type)) return null;
    const body = await readCapped(response, POSTER_LIMIT);
    return body?.length ? `data:${type};base64,${Buffer.from(body).toString("base64")}` : null;
  } catch {
    return null;
  }
}

/** Title, name and cover of a video somebody shared. Only fixed provider addresses are asked. */
export async function readNexusVideoPreview(
  raw: string,
  request: typeof fetch = fetch,
  signal: AbortSignal = AbortSignal.timeout(7000),
): Promise<NexusVideoPreview | null> {
  const load: Load = (url) =>
    request(url, {
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal,
    });

  const tiktok = parseTikTokLink(raw);
  if (tiktok) {
    const videoId = await resolveTikTokPostId(tiktok.url, request, signal);
    if (!videoId) return null;
    const addresses = new Set([
      tiktok.url,
      `https://www.tiktok.com/@/video/${videoId}`,
      `https://www.tiktok.com/@tiktok/video/${videoId}`,
    ]);
    for (const address of addresses) {
      const meta = await readMeta(tiktokOEmbedUrl(address), load);
      if (!meta || (videoIdFromOEmbed(meta) ?? videoId) !== videoId) continue;
      const title = line(meta.title, 200);
      const author = line(meta.author_name, 60);
      if (!title && !author && !meta.thumbnail_url) continue;
      return { videoId, title, author, poster: await readPoster(meta.thumbnail_url, load) };
    }
    return { videoId, title: "", author: "", poster: null };
  }

  const video = parseExternalVideo(raw);
  if (!video) return null;
  const address = encodeURIComponent(video.url);
  const meta = await readMeta(
    video.provider === "youtube"
      ? `https://www.youtube.com/oembed?format=json&url=${address}`
      : `https://vimeo.com/api/oembed.json?url=${address}`,
    load,
  );
  if (!meta) return null;
  return {
    videoId: video.id,
    title: line(meta.title, 200),
    author: line(meta.author_name, 60),
    poster: await readPoster(meta.thumbnail_url, load),
  };
}
