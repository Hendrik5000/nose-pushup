import { parseTikTokLink, tiktokOEmbedUrl, videoIdFromOEmbed } from "./link-embeds";

/** The body, or null as soon as it is larger than allowed. */
export async function readCapped(response: Response, limit: number): Promise<Uint8Array | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const all = new Uint8Array(bytes);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

/** Resolve only shared TikTok posts. Never fetch the video or follow an arbitrary redirect. */
export async function resolveTikTokPostId(
  raw: string,
  request: typeof fetch = fetch,
  signal: AbortSignal = AbortSignal.timeout(7000),
): Promise<string | null> {
  const initial = parseTikTokLink(raw);
  if (!initial) return null;
  if (initial.videoId) return initial.videoId;
  let url = initial.url;

  // HEAD only, stop as soon as the canonical post ID is visible.
  for (let hop = 0; hop < 4; hop++) {
    try {
      const response = await request(url, {
        method: "HEAD",
        redirect: "manual",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal,
      });
      if (response.status < 300 || response.status >= 400) break;
      const location = response.headers.get("location");
      if (!location) break;
      const next = parseTikTokLink(new URL(location, url).toString());
      if (!next) return null;
      if (next.videoId) return next.videoId;
      if (next.url === url) break;
      url = next.url;
    } catch {
      break;
    }
  }

  // Fixed official metadata endpoint, strict size cap, no redirects.
  try {
    const response = await request(tiktokOEmbedUrl(initial.url), {
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal,
    });
    if (!response.ok) return null;
    const body = await readCapped(response, 65536);
    return body && videoIdFromOEmbed(JSON.parse(new TextDecoder().decode(body)));
  } catch {
    return null;
  }
}
