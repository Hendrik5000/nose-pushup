import { useCallback } from "react";
import { motionTime, prefersReducedMotion } from "./alo-motion";

/**
 * A ref for what fills a box and arrives later: instead of jumping to its new height the box
 * around it glides there. The size the box opens with, and a change of the screen itself, are never animated.
 */
export function useGlidingHeight() {
  return useCallback((content: HTMLElement | null) => {
    const box = content?.parentElement;
    if (!box) return;
    let height = 0;
    let screen = window.innerHeight;
    let glide: Animation | null = null;
    const watch = new ResizeObserver(() => {
      if (glide) return;
      const before = height;
      height = box.offsetHeight;
      const sameScreen = screen === window.innerHeight;
      screen = window.innerHeight;
      if (!before || !sameScreen || Math.abs(height - before) < 2 || prefersReducedMotion()) return;
      glide = box.animate([{ height: `${before}px` }, { height: `${height}px` }], {
        duration: motionTime(getComputedStyle(box).getPropertyValue("--alo-page-time")),
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      });
      // What came in meanwhile is seen once the box has its own height again.
      glide.onfinish = glide.oncancel = () => {
        glide = null;
      };
    });
    watch.observe(box);
    return () => {
      watch.disconnect();
      glide?.cancel();
    };
  }, []);
}
