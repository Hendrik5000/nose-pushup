/** One answer for every animated part: does this person want less motion?
    Both the system setting and Alo's own switch count. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  return (
    typeof document !== "undefined" && document.documentElement?.dataset?.aloMotion === "reduced"
  );
}

/** For `scrollIntoView` and `scrollTo`, whose smooth movement no stylesheet can switch off. */
export function scrollMotion(): ScrollBehavior {
  return prefersReducedMotion() ? "instant" : "smooth";
}
