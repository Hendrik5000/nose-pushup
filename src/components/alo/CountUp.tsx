import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";

const COUNT_MS = 750;
const german = (value: number) => Math.round(value).toLocaleString("de-DE");

/**
 * A number that counts up to its value when it first comes into view, and on from there
 * when it changes. The page itself always holds the final text, so nothing waits for it.
 */
export function CountUp({
  value,
  text = german,
}: {
  value: number;
  text?: (value: number) => string;
}) {
  const place = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const write = useRef(text);
  useEffect(() => {
    write.current = text;
  });

  useEffect(() => {
    const node = place.current?.firstChild;
    if (!node) return;
    node.nodeValue = write.current(value);
    if (shown.current === value) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      shown.current = value;
      return;
    }
    let frame = 0;
    const count = () => {
      const from = shown.current;
      const start = performance.now();
      const step = (now: number) => {
        const passed = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
        shown.current = passed === 1 ? value : from + (value - from) * (1 - (1 - passed) ** 3);
        node.nodeValue = write.current(shown.current);
        if (passed < 1) frame = requestAnimationFrame(step);
      };
      step(start);
    };
    // A number in a closed tab or further down waits until someone can see it.
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watcher.disconnect();
      count();
    });
    watcher.observe(place.current!);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return <span ref={place}>{text(value)}</span>;
}
