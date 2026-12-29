import { useEffect, useRef, useState } from "react";
import { DartsBoard, type BoardMarker } from "./DartsBoard";
import { boardRadius, distanceThrow, limitSight, rangeMetres } from "@/lib/darts-distance";
import { prefersReducedMotion } from "@/lib/alo-motion";
import "./darts-distance.css";

type Props = {
  throws: readonly BoardMarker[];
  onThrow: (hit: ReturnType<typeof distanceThrow>) => void;
};
const start = { x: -0.68, y: 0.76 };
export function DartsDistanceStage({ throws, onThrow }: Props) {
  const [aim, setAim] = useState(start);
  const [speed, setSpeed] = useState(11);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const drag = useRef<{
    id: number;
    left: number;
    top: number;
    x: number;
    y: number;
    radius: number;
  } | null>(null);
  const dart = useRef<SVGSVGElement>(null);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  function fire() {
    if (timer.current !== null || drag.current) return;
    const shot = distanceThrow(aim, speed);
    setBusy(true);
    const duration = prefersReducedMotion() ? 0 : shot.seconds * 1800;
    // Project flight onto the lane. The sight and impact share the board's SVG scale.
    if (duration)
      dart.current?.animate?.(
        Array.from({ length: 31 }, (_, i) => {
          const t = i / 30;
          const perspective = t / (0.18 + 0.82 * t);
          const arc = (4.905 * shot.seconds ** 2 * t * (1 - t)) / boardRadius;
          return {
            left: 50 + shot.x * 23.4 * perspective + "%",
            top: 93 - 49 * perspective + 23.4 * (shot.y * perspective - arc) + "%",
            transform: "translate(-50%, -50%) scale(" + (1 - 0.78 * perspective) + ")",
            opacity: 1,
          };
        }),
        { duration },
      );
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setBusy(false);
      setFeedback(
        shot.label +
          (shot.area === "miss"
            ? " · " +
              (Math.abs(shot.x) > Math.abs(shot.y)
                ? shot.x < 0
                  ? "zu weit links"
                  : "zu weit rechts"
                : shot.y < 0
                  ? "zu hoch"
                  : "zu tief")
            : ""),
      );
      setAim(start);
      onThrow(shot);
    }, duration);
  }
  return (
    <div className="dart-range">
      <div
        className="dart-lane"
        onPointerDown={(e) => {
          if (busy || !e.isPrimary || e.button !== 0 || drag.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            left: e.clientX,
            top: e.clientY,
            ...aim,
            radius: e.currentTarget.getBoundingClientRect().width * 0.234,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d?.id !== e.pointerId) return;
          setAim({
            x: limitSight(d.x + (e.clientX - d.left) / d.radius),
            y: limitSight(d.y + (e.clientY - d.top) / d.radius),
          });
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
      >
        <div className="dart-wall">
          <DartsBoard throws={throws} className="block w-full rounded-full" />
        </div>
        <span className="dart-meters">{rangeMetres.toFixed(2).replace(".", ",")} m</span>
        <svg
          aria-hidden="true"
          className="dart-reticle"
          style={{ left: 50 + aim.x * 23.4 + "%", top: 44 + aim.y * 23.4 + "%" }}
          viewBox="0 0 40 40"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="20" cy="20" r="13" />
          <path d="M20 0v12m0 16v12M0 20h12m16 0h12" />
          <circle cx="20" cy="20" r="1" />
        </svg>
        <svg ref={dart} className="dart-flight" viewBox="0 0 36 96" aria-hidden="true">
          <path fill="#ddd" d="M18 0l2 30h-4z" />
          <rect x="14" y="24" width="8" height="43" rx="4" fill="#d5aa62" />
          <path stroke="#413526" strokeWidth="6" strokeDasharray="1 3" d="M18 28v28" />
          <path fill="#76eac8" d="M18 52L1 81l5 14 12-9 12 9 5-14z" />
          <path fill="#127569" d="M18 52v34l12 9 5-14z" />
        </svg>
      </div>
      <p role="status">
        {busy ? "Pfeil fliegt …" : feedback || "Zum Zielen über die Bahn ziehen."}
      </p>
      <fieldset disabled={busy}>
        {(["x", "y"] as const).map((axis) => (
          <label key={axis}>
            {axis === "x" ? "Seitlich" : "Höhe"}
            <input
              type="range"
              min={-1.65}
              max={1.65}
              step={0.005}
              value={axis === "x" ? aim.x : -aim.y}
              onChange={(e) =>
                setAim({ ...aim, [axis]: +e.target.value * (axis === "x" ? 1 : -1) })
              }
            />
          </label>
        ))}
        <label>
          Wurfkraft
          <input
            type="range"
            min={9}
            max={16}
            step={0.1}
            value={speed}
            onChange={(e) => setSpeed(+e.target.value)}
          />
          <output>{speed.toFixed(1).replace(".", ",")} m/s</output>
        </label>
        <button
          type="button"
          className="w-full rounded-xl bg-primary font-bold text-primary-foreground"
          onClick={fire}
        >
          Werfen
        </button>
      </fieldset>
    </div>
  );
}
