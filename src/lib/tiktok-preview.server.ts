import { parseTikTokLink, tiktokOEmbedUrl, videoIdFromOEmbed } from "./link-embeds";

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
    if (!response.ok || !response.body) return null;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let body = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 65536) {
          await reader.cancel();
          return null;
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
      return videoIdFromOEmbed(JSON.parse(body));
    } finally {
      reader.releaseLock();
    }
  } catch {
    return null;
  }
}
