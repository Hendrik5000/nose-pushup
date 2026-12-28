import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Lets the remaining `[data-glide]` children slide to their new place when one of them
 * appears or disappears, instead of jumping. Does nothing when motion is reduced.
 */
export function useGlide(container: RefObject<HTMLElement | null>, order: string) {
  const places = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return void places.current.clear();
    const still =
      document.documentElement.dataset.aloMotion === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, { x: number; y: number }>();
    for (const child of root.querySelectorAll<HTMLElement>("[data-glide]")) {
      const id = child.dataset.glide ?? "";
      // Layout position, unaffected by a movement that is still running.
      const place = { x: child.offsetLeft, y: child.offsetTop };
      next.set(id, place);
      const before = places.current.get(id);
      if (still || !before || (before.x === place.x && before.y === place.y)) continue;
      child.animate(
        [
          { transform: `translate(${before.x - place.x}px, ${before.y - place.y}px)` },
          { transform: "none" },
        ],
        { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
    places.current = next;
  }, [container, order]);
}
