/** Some in-app browsers report zero while rotating or resuming. Keep the last
 * healthy CSS value if neither measurement is useful, otherwise follow the
 * visual viewport for ordinary changes such as opening the keyboard. */
export function getUsableViewportHeight(visual: number | undefined, layout: number): number | null {
  if (visual !== undefined && Number.isFinite(visual) && visual > 0) return visual;
  return Number.isFinite(layout) && layout > 0 ? layout : null;
}
