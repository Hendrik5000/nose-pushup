import { useLayoutEffect, useMemo } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { subscribeAloOwner } from "@/lib/alo-store";
import { createDockMeltController } from "./dock-melt-controller";
import "@/alo-craft.css";

/**
 * Drag one picture onto another and the two melt into one. The same can be done without
 * dragging under "App-Ordner", which also works with the keyboard.
 */
export function useDockMelt(
  scope: string,
  isCurrent: () => boolean,
  canMelt: (from: string, onto: string) => boolean,
  onMelt: (from: string, onto: string) => void,
) {
  const controller = useMemo(createDockMeltController, []);
  useLayoutEffect(() => {
    const unsubscribe = subscribeAloOwner(controller.clear);
    window.addEventListener("blur", controller.clear);
    const visibility = () => {
      if (document.hidden) controller.clear();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      unsubscribe();
      window.removeEventListener("blur", controller.clear);
      document.removeEventListener("visibilitychange", visibility);
      controller.clear();
    };
  }, [controller, scope]);

  return (id: string) =>
    controller.bind(id, {
      isCurrent,
      canMelt,
      onMelt,
      reducedMotion: prefersReducedMotion,
    });
}
