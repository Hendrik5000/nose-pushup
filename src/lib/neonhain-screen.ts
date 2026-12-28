const screens = ["intro", "playing", "paused", "ended"] as const;
export type NeonhainScreen = (typeof screens)[number];

/** Which screen the sandboxed game shows right now; anything else than a known name is ignored. */
export function readNeonhainScreen(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
): NeonhainScreen | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as { type?: unknown; screen?: unknown } | null;
  if (!data || typeof data !== "object" || data.type !== "alo:neonhain:screen:v1") return null;
  return screens.find((screen) => screen === data.screen) ?? null;
}
