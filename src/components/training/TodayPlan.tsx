import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Camera, Hand, Play, ScanFace } from "lucide-react";
import { ExerciseFigure } from "./ExerciseFigure";
import "./today-plan.css";

export type CountingMode = "nose" | "manual" | "camera";

const MODES = [
  { id: "nose", label: "Nase", Icon: ScanFace },
  { id: "manual", label: "Manuell", Icon: Hand },
  { id: "camera", label: "Kamera", Icon: Camera },
] as const;

/** What to train today, in one card: how far the day is, what comes, how to count, and the start. */
export function TodayPlan({
  headline,
  plan,
  done,
  goal,
  goalEditor,
  mode,
  onMode,
  children,
}: {
  headline: string;
  plan: { title: string; sets: number; reps: number; rest_s: number; recoveryDay: boolean };
  /** Push-ups saved today, or null while nobody knows. */
  done: number | null;
  goal: number;
  goalEditor: ReactNode;
  mode: CountingMode;
  onMode: (mode: CountingMode) => void;
  /** The explanation that folds out below. */
  children: ReactNode;
}) {
  return (
    <section className="alo-today-plan" aria-labelledby="today-plan-title">
      <div className="alo-today-plan-card" data-figure-card="">
        <ExerciseFigure id="pushup" />
        <h2 id="today-plan-title">{headline}</h2>
        {done !== null && (
          <div className="alo-today-plan-goal">
            <progress
              aria-label={`${done} von ${goal} Liegestützen heute`}
              value={Math.min(done, goal)}
              max={goal}
            />
            <p aria-hidden="true">
              <strong>{done}</strong> heute geschafft
            </p>
          </div>
        )}
        {goalEditor}
        <dl>
          <div>
            <dt>Sätze</dt>
            <dd>{plan.sets}</dd>
          </div>
          <div>
            <dt>Wiederholungen</dt>
            <dd>{plan.reps}</dd>
          </div>
          <div>
            <dt>Pause</dt>
            <dd>{plan.rest_s} s</dd>
          </div>
        </dl>
        <div className="alo-today-plan-modes" role="group" aria-label="Zählmethode">
          {MODES.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}>
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <Link
          to="/workout/$exerciseId"
          params={{ exerciseId: "pushup" }}
          search={{
            mode,
            sets: plan.sets,
            reps: plan.reps,
            rest_s: plan.rest_s,
            title: plan.title,
          }}
          className="alo-today-plan-start"
        >
          <Play aria-hidden="true" />
          {plan.recoveryDay ? "Leichte Einheit starten" : "Training starten"}
        </Link>
      </div>
      {children}
    </section>
  );
}
