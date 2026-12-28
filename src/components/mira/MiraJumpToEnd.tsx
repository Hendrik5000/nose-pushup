import { useEffect, useState, type RefObject } from "react";
import { ArrowDown } from "lucide-react";
import { prefersReducedMotion } from "@/lib/alo-motion";

/** A way back down once someone has scrolled up far enough to lose the newest answer. */
export function MiraJumpToEnd({
  scroller,
  watch,
}: {
  scroller: RefObject<HTMLElement | null>;
  /** Changes whenever the conversation does. */
  watch: unknown;
}) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const check = () =>
      setAway(
        node.scrollHeight - node.scrollTop - node.clientHeight >
          Math.max(240, node.clientHeight * 0.75),
      );
    check();
    node.addEventListener("scroll", check, { passive: true });
    const size = new ResizeObserver(check);
    size.observe(node);
    return () => {
      node.removeEventListener("scroll", check);
      size.disconnect();
    };
  }, [scroller, watch]);

  if (!away) return null;
  return (
    <button
      type="button"
      className="mi-jump"
      aria-label="Zum Ende des Gesprächs"
      onClick={() =>
        scroller.current?.scrollTo({
          top: scroller.current.scrollHeight,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        })
      }
    >
      <ArrowDown aria-hidden="true" />
    </button>
  );
}
