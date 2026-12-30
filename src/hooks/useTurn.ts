import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";

/** Something round: turned by hand, with a slider, or by itself to a chosen side. */
export function useTurn(first: number) {
  const [angle, setAngle] = useState(first);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const set = (next: number) => {
    cancelAnimationFrame(frame.current);
    setAngle(((next % 360) + 360) % 360);
  };
  const turnTo = (goal: number) => {
    if (prefersReducedMotion()) return set(goal);
    cancelAnimationFrame(frame.current);
    const way = ((((goal - angle) % 360) + 540) % 360) - 180;
    let start = 0;
    const step = (time: number) => {
      start ||= time;
      const share = Math.min(1, (time - start) / 520);
      setAngle((((angle + way * (1 - (1 - share) ** 3)) % 360) + 360) % 360);
      if (share < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  return { angle, set, turnTo };
}
