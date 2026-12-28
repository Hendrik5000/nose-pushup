import { useLayoutEffect, useRef } from "react";

/**
 * The marker behind the current dock destination. It glides to the next one instead of
 * jumping. Until it is measured, the destination keeps its own background.
 */
export function AloDockGlider({
  current,
  pins,
}: {
  current: string | null;
  pins: readonly string[];
}) {
  const glider = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const marker = glider.current;
    const dock = marker?.parentElement;
    if (!marker || !dock) return;
    const place = () => {
      const target = dock.querySelector<HTMLElement>("[aria-current]");
      if (!target) {
        delete dock.dataset.glider;
        return;
      }
      const from = dock.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      marker.style.setProperty("--alo-glider-x", `${to.left - from.left - dock.clientLeft}px`);
      marker.style.setProperty("--alo-glider-y", `${to.top - from.top - dock.clientTop}px`);
      marker.style.setProperty("--alo-glider-width", `${to.width}px`);
      marker.style.setProperty("--alo-glider-height", `${to.height}px`);
      if (dock.dataset.glider !== "true") {
        // Appear in place the first time; only later changes move.
        marker.style.transition = "none";
        dock.dataset.glider = "true";
        void marker.offsetWidth;
        marker.style.transition = "";
      }
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(dock);
    return () => resize.disconnect();
  }, [current, pins]);
  return <span ref={glider} className="alo-dock-glider" aria-hidden="true" hidden={!current} />;
}
