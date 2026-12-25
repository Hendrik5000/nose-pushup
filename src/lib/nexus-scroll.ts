type ScrollMetrics = { scrollHeight: number; clientHeight: number; scrollTop: number };

/** Ignore subpixel offsets and keep a small buffer at the end of the chat. */
export function nexusNearLatest(metrics: ScrollMetrics, tolerance = 72): boolean {
  return Math.max(0, metrics.scrollHeight - metrics.clientHeight - metrics.scrollTop) <= tolerance;
}

/** Never scroll the document, only the message pane. */
export function scrollNexusLatest(pane: HTMLElement): void {
  pane.scrollTop = Math.max(0, pane.scrollHeight - pane.clientHeight);
}

export function scrollNexusMessage(
  pane: HTMLElement | null,
  message: HTMLElement | null,
  behavior: ScrollBehavior = "instant",
): boolean {
  if (!pane || !message || !pane.contains(message)) return false;
  const paneBounds = pane.getBoundingClientRect();
  const bounds = message.getBoundingClientRect();
  const top =
    pane.scrollTop + bounds.top - paneBounds.top - (pane.clientHeight - bounds.height) / 2;
  pane.scrollTo({ top: Math.max(0, top), behavior });
  return true;
}
