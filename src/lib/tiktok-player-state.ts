export type TikTokPlayerPhase =
  "idle" | "resolving" | "loading" | "ready" | "unconfirmed" | "error";

/** How long the cover waits for the player's own "ready" before it steps aside. */
export const TIKTOK_PLAYER_TIMEOUT_MS = 9_000;

export function isTikTokPostId(value: unknown): value is string {
  return typeof value === "string" && /^\d{6,25}$/.test(value);
}

/** Only accept messages from this exact official iframe, never another chat player. */
export function readTikTokPlayerMessage(
  event: Pick<MessageEvent, "origin" | "source" | "data">,
  frameWindow: Window | null | undefined,
): "ready" | "error" | null {
  if (
    !frameWindow ||
    event.origin !== "https://www.tiktok.com" ||
    event.source !== frameWindow ||
    event.data?.["x-tiktok-player"] !== true
  )
    return null;
  if (event.data.type === "onPlayerReady") return "ready";
  if (event.data.type === "onPlayerError" || event.data.type === "onError") return "error";
  return null;
}
