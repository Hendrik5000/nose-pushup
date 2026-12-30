import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { ArrowRight, Minus, Plus, X } from "lucide-react";
import { ExerciseStage, exerciseTone } from "@/components/training/ExerciseStage";
import { WorkoutResult } from "@/components/training/WorkoutResult";
import { WorkoutRing } from "@/components/training/WorkoutRing";
import { REST_MAX, REST_MIN, REST_STEP, type CaliGoal } from "@/lib/cali-clock";
import type { CaliSet } from "@/lib/cali-session";
import type { CaliSkill } from "@/lib/calisthenics";
import { restClock } from "@/lib/workout-ring";
import "./cali-session.css";

const EFFORT = [
  "Sehr leicht",
  "Leicht",
  "Locker",
  "Etwas schwer",
  "Mittel",
  "Ziemlich schwer",
  "Schwer",
  "Sehr schwer",
  "Fast alles gegeben",
  "Nichts ging mehr",
];
const amount = (count: number, isHold: boolean) => `${count} ${isHold ? "Sek." : "Wdh."}`;
const noRing = { beat: 0, wins: 0, rest: null, restSeconds: 0, total: null, best: null };

/** Before and during a set. For repetitions the whole surface counts. */
export function CaliStage({
  skill,
  phase,
  number,
  count,
  readyLeft,
  goal,
  best,
  onTouch,
}: {
  skill: CaliSkill;
  phase: "idle" | "ready" | "active";
  number: number;
  count: number;
  readyLeft: number;
  goal: CaliGoal | null;
  best: number | null;
  onTouch: () => void;
}) {
  const isHold = skill.unit === "seconds";
  if (phase === "idle")
    return (
      <section className="cali-session-stage" data-figure-card="" aria-label={`Satz ${number}`}>
        <ExerciseStage id={skill.id} />
        <h2>Satz {number}</h2>
        {goal ? (
          <p>
            {goal.opens ? (
              <>
                <strong>{amount(goal.count, isHold)}</strong> öffnen {goal.opens.name}
              </>
            ) : (
              <>
                Mit <strong>{amount(goal.count, isHold)}</strong> beherrschst du diesen Skill
              </>
            )}
          </p>
        ) : (
          best !== null && <p>Du beherrschst diesen Skill</p>
        )}
        {best !== null && best > 0 && <p>Dein Bestwert: {amount(best, isHold)}</p>}
      </section>
    );
  const inside = (
    <>
      {phase === "ready" ? (
        <span key={readyLeft} className="cali-session-ready">
          {readyLeft}
        </span>
      ) : (
        <WorkoutRing
          {...noRing}
          active
          beat={count}
          count={count}
          goal={goal?.count ?? null}
          best={goal ? null : best}
        />
      )}
      <span className="cali-session-hint">
        {phase === "ready"
          ? "Geh in die Position. Antippen startet sofort."
          : isHold
            ? "Sekunden"
            : "Tippe irgendwo auf die Fläche"}
      </span>
    </>
  );
  if (phase === "active" && isHold)
    return (
      <section className="cali-session-stage" data-running="" aria-label={`Satz ${number}`}>
        {inside}
      </section>
    );
  return (
    <button
      type="button"
      className="cali-session-stage"
      data-running=""
      data-alo-still=""
      aria-label={phase === "ready" ? "Sofort starten" : `Wiederholung zählen, bisher ${count}`}
      onPointerDown={(event) => event.button === 0 && onTouch()}
      // A pointer has already counted; this is the keyboard or a screen reader.
      onClick={(event) => event.detail === 0 && onTouch()}
    >
      {inside}
    </button>
  );
}

/** The number can be put right first; one tap on how hard it was keeps the set. */
export function CaliEffort({
  number,
  count,
  isHold,
  onCount,
  onEffort,
  onDiscard,
}: {
  number: number;
  count: number;
  isHold: boolean;
  onCount: (count: number) => void;
  onEffort: (rpe: number) => void;
  onDiscard: () => void;
}) {
  return (
    <section className="cali-session-stage" data-effort="" aria-label="Satz bewerten">
      <p>Satz {number} geschafft</p>
      <div className="cali-session-count" role="group" aria-label="Zahl anpassen">
        <button
          type="button"
          aria-label="Eins weniger"
          disabled={count <= 1}
          onClick={() => onCount(count - 1)}
        >
          <Minus aria-hidden="true" />
        </button>
        <output aria-live="polite">
          <strong>{count}</strong> <span>{isHold ? "Sekunden" : "Wiederholungen"}</span>
        </output>
        <button type="button" aria-label="Eins mehr" onClick={() => onCount(count + 1)}>
          <Plus aria-hidden="true" />
        </button>
      </div>
      <h2>Wie schwer war das?</h2>
      <p>1 ist sehr leicht, 10 alles gegeben. Antippen behält den Satz.</p>
      <div className="cali-session-effort">
        {EFFORT.map((label, index) => (
          <button
            key={label}
            type="button"
            className="alo-effort"
            aria-label={`${index + 1} von 10 · ${label}`}
            style={{ "--effort": index + 1 } as CSSProperties}
            onClick={() => onEffort(index + 1)}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <button type="button" className="cali-session-quiet" onClick={onDiscard}>
        Satz nicht behalten
      </button>
    </section>
  );
}

export function CaliRest({
  left,
  length,
  onChange,
  onSkip,
}: {
  left: number;
  length: number;
  onChange: (by: number) => void;
  onSkip: () => void;
}) {
  return (
    <section className="cali-session-stage" aria-label="Pause">
      <WorkoutRing
        {...noRing}
        active={false}
        count={0}
        goal={null}
        rest={left}
        restSeconds={length}
      />
      <div className="cali-session-rest">
        <button
          type="button"
          aria-label={`Pause ${REST_STEP} Sekunden kürzer`}
          disabled={length <= REST_MIN}
          onClick={() => onChange(-REST_STEP)}
        >
          −{REST_STEP} s
        </button>
        <span>Pause {restClock(length)}</span>
        <button
          type="button"
          aria-label={`Pause ${REST_STEP} Sekunden länger`}
          disabled={length >= REST_MAX}
          onClick={() => onChange(REST_STEP)}
        >
          +{REST_STEP} s
        </button>
      </div>
      <button type="button" className="cali-session-main" onClick={onSkip}>
        Pause überspringen
      </button>
    </section>
  );
}

/** Every set as a bar, measured against the best one of today. */
export function CaliSets({
  sets,
  isHold,
  onRemove,
}: {
  sets: CaliSet[];
  isHold: boolean;
  onRemove?: (id: string) => void;
}) {
  if (!sets.length) return null;
  const top = Math.max(...sets.map((set) => set.count));
  return (
    <section className="cali-session-sets" aria-labelledby="cali-sets">
      <h2 id="cali-sets">Deine Sätze</h2>
      <ol>
        {sets.map((set, index) => (
          <li key={set.id} style={{ "--share": set.count / top } as CSSProperties}>
            <span>
              Satz {index + 1} <small>Anstrengung {set.rpe} von 10</small>
            </span>
            <strong>{amount(set.count, isHold)}</strong>
            {onRemove && (
              <button
                type="button"
                aria-label={`Satz ${index + 1} entfernen`}
                onClick={() => onRemove(set.id)}
              >
                <X aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CaliDone({
  skill,
  sets,
  note,
  best,
  isBest,
  opened,
  onAgain,
}: {
  skill: CaliSkill;
  sets: CaliSet[];
  note: string;
  best: number;
  isBest: boolean;
  opened: CaliSkill | null;
  onAgain: () => void;
}) {
  const isHold = skill.unit === "seconds";
  return (
    <div className="cali-session-done">
      <WorkoutResult
        result={{ count: best, durationMs: 0, isBest }}
        exercise={sets.length > 1 ? `${skill.name}, bester Satz` : skill.name}
        seconds={isHold}
        onAgain={onAgain}
      />
      <div>
        <p role="status">{note}</p>
        {opened && (
          <Link
            to="/cali-workout/$skillId"
            params={{ skillId: opened.id }}
            className="cali-session-opened"
            data-figure-card=""
            {...exerciseTone(opened.id)}
          >
            <ExerciseStage id={opened.id} />
            <span>
              Neu geöffnet <strong>{opened.name}</strong>
            </span>
            <ArrowRight aria-hidden="true" />
          </Link>
        )}
        <CaliSets sets={sets} isHold={isHold} />
        <Link to="/calisthenics" className="cali-session-main">
          Zurück zu Calisthenics
        </Link>
      </div>
    </div>
  );
}
