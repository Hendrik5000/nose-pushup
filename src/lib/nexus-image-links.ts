export type NexusImageLink = {
  provider: "image";
  /** What the message linked to. */
  url: string;
  /** The picture itself. */
  src: string;
  host: string;
  /**
   * Large public picture hosts load on their own. Any other address waits for a tap: loading
   * a picture tells its server the reader's IP address, and anybody can run such a server.
   */
  known: boolean;
};

const KNOWN_HOSTS = new Set([
  "i.imgur.com",
  "i.giphy.com",
  "media.giphy.com",
  "media.tenor.com",
  "c.tenor.com",
  "upload.wikimedia.org",
  "images.unsplash.com",
  "images.pexels.com",
  "pbs.twimg.com",
  "i.redd.it",
  "preview.redd.it",
  "i.ibb.co",
  "i.postimg.cc",
  "cdn.discordapp.com",
  "media.discordapp.net",
]);
const PICTURE = /\.(?:jpe?g|png|webp|gif|avif)$/i;
/** These hosts serve pictures without a file name at the end. */
const isPicturePath = (url: URL) =>
  PICTURE.test(url.pathname) ||
  (url.hostname === "images.unsplash.com" &&
    /^\/(?:photo|premium_photo)-[\w-]+$/.test(url.pathname)) ||
  (url.hostname === "pbs.twimg.com" &&
    /^\/media\/[\w-]+$/.test(url.pathname) &&
    /^(?:jpg|png|webp)$/.test(url.searchParams.get("format") ?? ""));

export function parseImageLink(raw: string): NexusImageLink | null {
  if (raw.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // A picture over plain http would be blocked in the page anyway.
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  url.hash = "";
  if (url.hostname === "giphy.com" || url.hostname === "www.giphy.com") {
    const id = /^\/gifs\/(?:[\w-]+-)?([A-Za-z0-9]{8,40})\/?$/.exec(url.pathname)?.[1];
    if (!id) return null;
    const src = `https://i.giphy.com/media/${id}/giphy.webp`;
    return { provider: "image", url: url.toString(), src, host: "giphy.com", known: true };
  }
  // An address without a dot or made of numbers is a device in somebody's own network.
  if (!/\.[a-z]{2,}$/i.test(url.hostname) || /\.(?:local|internal|lan|home)$/i.test(url.hostname))
    return null;
  if (!isPicturePath(url)) return null;
  const href = url.toString();
  return {
    provider: "image",
    url: href,
    src: href,
    host: url.hostname.replace(/^www\./, ""),
    known: KNOWN_HOSTS.has(url.hostname),
  };
}
