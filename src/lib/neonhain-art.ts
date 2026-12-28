/** The opaque game frame may ask its own page for the picture and figure package, nobody else. */
export function isNeonhainArtRequest(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
): boolean {
  if (!frame || event.source !== frame || event.origin !== "null") return false;
  const data = event.data as { type?: unknown } | null;
  return data !== null && typeof data === "object" && data.type === "alo:neonhain:art-request:v1";
}
