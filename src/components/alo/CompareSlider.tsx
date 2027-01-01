import { useEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { followThrough, splitLine } from "@/lib/follow-through";
import "@/alo-craft.css";

/**
 * Before on the left, after on the right. The line is held in the middle, so its ends come
 * after the finger, bend it and swing back. Arrow keys move it like any slider.
 */
export function CompareSlider({ before, after }: { before: ReactNode; after: ReactNode }) {
  const [place, setPlace] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const wanted = useRef(place);
  const wake = useRef(() => {});
  useEffect(() => {
    const frame = box.current;
    if (!frame) return;
    let ends = { at: wanted.current, speed: 0 };
    let run = 0;
    let last = 0;
    const draw = () => {
      const { clientWidth: width, clientHeight: height } = frame;
      if (!width || !height) return;
      // Two words need room; on a very small picture the line alone says it.
      frame.toggleAttribute("data-small", width < 200);
      const middle = (wanted.current / 100) * width;
      const d = splitLine(middle, (ends.at / 100) * width, height);
      line.current?.setAttribute("d", d);
      if (top.current) top.current.style.clipPath = `path("${d} L 0 ${height} L 0 0 Z")`;
    };
    const step = (now: number) => {
      ends = followThrough(ends, wanted.current, Math.min(0.032, (now - last) / 1000));
      last = now;
      draw();
      const resting = Math.abs(ends.at - wanted.current) < 0.05 && Math.abs(ends.speed) < 0.5;
      if (resting) {
        ends = { at: wanted.current, speed: 0 };
        draw();
      }
      run = resting ? 0 : requestAnimationFrame(step);
    };
    wake.current = () => {
      if (prefersReducedMotion()) {
        ends = { at: wanted.current, speed: 0 };
        draw();
      } else if (!run) {
        last = performance.now();
        run = requestAnimationFrame(step);
      }
    };
    const size = new ResizeObserver(draw);
    size.observe(frame);
    draw();
    return () => {
      size.disconnect();
      cancelAnimationFrame(run);
    };
  }, []);
  return (
    <div ref={box} className="alo-compare" data-alo-still>
      <div className="alo-compare-after">{after}</div>
      <div ref={top} className="alo-compare-before" aria-hidden="true">
        {before}
      </div>
      <svg aria-hidden="true">
        <path ref={line} />
      </svg>
      <span className="alo-compare-grip" style={{ insetInlineStart: `${place}%` }} />
      <span className="alo-compare-word">Vorher</span>
      <span className="alo-compare-word">Nachher</span>
      <input
        type="range"
        min={0}
        max={100}
        value={place}
        aria-label="Vorher und nachher vergleichen"
        aria-valuetext={`${place} Prozent vorher`}
        onChange={(event) => {
          wanted.current = event.target.valueAsNumber;
          setPlace(wanted.current);
          wake.current();
        }}
      />
    </div>
  );
}
