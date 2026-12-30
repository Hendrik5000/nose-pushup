import { useEffect } from "react";

type Refresh = () => unknown;
const parts = new Set<Refresh>();

/** What the open page can read again. Several parts of a page may register. */
export function onPageRefresh(refresh: Refresh): () => void {
  // A wrapper of its own, so the same function registered twice is also removed twice.
  const part = () => refresh();
  parts.add(part);
  return () => void parts.delete(part);
}
export function usePageRefresh(refresh: Refresh) {
  useEffect(() => onPageRefresh(refresh), [refresh]);
}
export const canRefreshPage = () => parts.size > 0;

/** Done when every part has answered; a failed part shows its own notice on the page. */
export async function refreshPage(): Promise<void> {
  await Promise.allSettled([...parts].map(async (part) => part()));
}

export const PULL_ARM = 64;
const SLOP = 12;
/** How far the sign has come down for a finger that moved `dy`, or null when it is no pull. */
export function pullDistance(dx: number, dy: number): number | null {
  if (dy <= SLOP || Math.abs(dx) > dy * 0.7) return null;
  return Math.min((dy - SLOP) * 0.5, PULL_ARM + 24);
}
