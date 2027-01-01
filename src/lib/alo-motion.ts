/** One answer for every animated part: does this person want less motion?
    Both the system setting and Alo's own switch count. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  return (
    typeof document !== "undefined" && document.documentElement?.dataset?.aloMotion === "reduced"
  );
}

/** A time from `alo-motion-tokens.css` in milliseconds. A build may write "260ms" as ".26s". */
export function motionTime(time: string): number {
  const value = Number.parseFloat(time) || 0;
  return /\dms\s*$/.test(time) ? value : value * 1000;
}

/** For `scrollIntoView` and `scrollTo`, whose smooth movement no stylesheet can switch off. */
export function scrollMotion(): ScrollBehavior {
  return prefersReducedMotion() ? "instant" : "smooth";
}
