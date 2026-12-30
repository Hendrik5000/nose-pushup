import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { LoadProblem } from "@/components/alo/LoadProblem";
import { useWorkoutRows } from "@/hooks/useWorkoutRows";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { BEST_VIEW, bodyFrom } from "@/lib/body-model";
import {
  agoText,
  EXERCISE_FOR,
  MUSCLE_IDS,
  MUSCLES,
  muscleStates,
  type MuscleId,
} from "@/lib/muscles";
import { historyExercise } from "@/lib/workout-history";
import type { ToolProps } from "./ToolKit";
import "./muscles.css";

/** Turns by hand, with the slider or to the side on which a chosen muscle lies. */
function useTurn() {
  const [angle, setAngle] = useState(24);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const set = (next: number) => {
    cancelAnimationFrame(frame.current);
    setAngle(((next % 360) + 360) % 360);
  };
  const turnTo = (goal: number) => {
    if (prefersReducedMotion()) return set(goal);
    cancelAnimationFrame(frame.current);
    const way = ((goal - angle + 540) % 360) - 180;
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

export function MuscleTool({ userId, close }: ToolProps) {
  const { rows, retry } = useWorkoutRows(userId, 35);
  const { angle, set, turnTo } = useTurn();
  const [chosen, setChosen] = useState<MuscleId | null>(null);
  const drag = useRef<{ x: number; angle: number; moved: boolean } | null>(null);
  if (rows === "failed")
    return <LoadProblem onRetry={retry}>Deine Trainings sind gerade nicht lesbar.</LoadProblem>;
  const states = muscleStates(rows ?? []);
  const choose = (id: MuscleId, turn: boolean) => {
    setChosen(id);
    if (turn) turnTo(BEST_VIEW[id]);
  };
  // Without a choice Alo names what has waited longest.
  const waiting = [...MUSCLE_IDS].sort(
    (a, b) => (states[b].days ?? 999) - (states[a].days ?? 999),
  )[0];
  const shown = chosen ?? waiting;
  const exercise = EXERCISE_FOR[shown];
  return (
    <>
      <div className="muscle-stage" aria-busy={rows === null}>
        <svg
          data-picture=""
          viewBox="-46 -4 92 192"
          role="img"
          aria-label={MUSCLE_IDS.map((id) => `${MUSCLES[id]} ${agoText(states[id].days)}`).join(
            ", ",
          )}
          onPointerDown={(event) => {
            drag.current = { x: event.clientX, angle, moved: false };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const from = drag.current;
            if (!from) return;
            const way = event.clientX - from.x;
            if (Math.abs(way) > 6) from.moved = true;
            if (from.moved) set(from.angle + way * 0.9);
          }}
          onPointerUp={(event) => {
            const moved = drag.current?.moved;
            drag.current = null;
            if (moved) return;
            const hit = document
              .elementFromPoint(event.clientX, event.clientY)
              ?.getAttribute("data-muscle") as MuscleId | null;
            if (hit) choose(hit, false);
          }}
          onPointerCancel={() => (drag.current = null)}
        >
          <defs>
            <radialGradient id="muscle-light" cx="0.36" cy="0.26" r="0.85">
              <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.38" />
            </radialGradient>
          </defs>
          <ellipse className="muscle-ground" cx="0" cy="182" rx="26" ry="3.4" />
          {bodyFrom(angle).map(({ key, muscle, x, y, rx, ry }) => (
            <g
              key={key}
              data-chosen={(muscle && muscle === chosen) || undefined}
              style={muscle ? ({ "--heat": states[muscle].heat } as CSSProperties) : undefined}
            >
              <ellipse
                cx={x}
                cy={y}
                rx={rx}
                ry={ry}
                data-muscle={muscle}
                className={muscle ? "muscle" : "muscle-skin"}
              />
              <ellipse
                cx={x}
                cy={y}
                rx={rx}
                ry={ry}
                fill="url(#muscle-light)"
                pointerEvents="none"
              />
            </g>
          ))}
        </svg>
        <label>
          <span className="sr-only">Körper drehen</span>
          <input
            type="range"
            className="tool-range"
            min={0}
            max={360}
            step={5}
            value={Math.round(angle)}
            aria-valuetext={
              Math.cos((angle * Math.PI) / 180) > 0.5
                ? "von vorn"
                : Math.cos((angle * Math.PI) / 180) < -0.5
                  ? "von hinten"
                  : "von der Seite"
            }
            onChange={(event) => set(Number(event.target.value))}
          />
        </label>
      </div>
      <ul className="muscle-list" aria-label="Muskeln">
        {MUSCLE_IDS.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={chosen === id}
              style={{ "--heat": states[id].heat } as CSSProperties}
              onClick={() => choose(id, true)}
            >
              <i aria-hidden="true" />
              {MUSCLES[id]}
            </button>
          </li>
        ))}
      </ul>
      {rows && (
        <section className="muscle-now" aria-live="polite">
          <h3>{MUSCLES[shown]}</h3>
          <p className="tool-line">
            {chosen ? "Zuletzt: " : "Wartet am längsten: "}
            {agoText(states[shown].days)}
            {states[shown].week > 0 && `, ${states[shown].week}-mal in den letzten sieben Tagen`}.
          </p>
          <Link
            to="/workout/$exerciseId"
            params={{ exerciseId: exercise }}
            className="tool-main tool-go"
            onClick={close}
          >
            {historyExercise(exercise).name} starten
          </Link>
        </section>
      )}
      <p className="tool-note">
        Je kräftiger die Farbe, desto kürzer ist das Training her. Gezeigt wird, was deine
        gespeicherten Übungen vor allem fordern, keine Messung.
      </p>
    </>
  );
}
