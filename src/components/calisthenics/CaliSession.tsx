import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { ExerciseStage, exerciseTone } from "@/components/training/ExerciseStage";
import { SetList } from "@/components/training/SetList";
import { WorkoutResult } from "@/components/training/WorkoutResult";
import { WorkoutRing } from "@/components/training/WorkoutRing";
import { REST_MAX, REST_MIN, REST_STEP, type CaliGoal } from "@/lib/cali-clock";
import type { CaliSet } from "@/lib/cali-session";
import type { CaliSkill } from "@/lib/calisthenics";
import { restClock } from "@/lib/workout-ring";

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
      <section className="training-session-stage" data-figure-card="" aria-label={`Satz ${number}`}>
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
        <span key={readyLeft} className="training-session-ready">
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
      <span className="training-session-hint">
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
      <section className="training-session-stage" data-running="" aria-label={`Satz ${number}`}>
        {inside}
      </section>
    );
  return (
    <button
      type="button"
      className="training-session-stage"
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
    <section className="training-session-stage" aria-label="Pause">
      <WorkoutRing
        {...noRing}
        active={false}
        count={0}
        goal={null}
        rest={left}
        restSeconds={length}
      />
      <div className="training-session-rest">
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
      <button type="button" className="training-session-main" onClick={onSkip}>
        Pause überspringen
      </button>
    </section>
  );
}

/** Every set of today; one that went wrong can be taken out. */
export function CaliSets({
  sets,
  isHold,
  onRemove,
}: {
  sets: CaliSet[];
  isHold: boolean;
  onRemove?: (id: string) => void;
}) {
  return (
    <SetList
      sets={sets.map((set) => ({ ...set, note: `Anstrengung ${set.rpe} von 10` }))}
      seconds={isHold}
      action={(set, index) =>
        onRemove && (
          <button
            type="button"
            aria-label={`Satz ${index + 1} entfernen`}
            onClick={() => onRemove(set.id)}
          >
            <X aria-hidden="true" />
          </button>
        )
      }
    />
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
    <div className="training-session-done">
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
            className="training-session-opened"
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
        <Link to="/calisthenics" className="training-session-main">
          Zurück zu Calisthenics
        </Link>
      </div>
    </div>
  );
}
