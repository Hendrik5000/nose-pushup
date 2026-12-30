import { useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Copy, Trash2 } from "lucide-react";
import { feedbackTap } from "@/lib/feedback";
import { historyExercise, type HistoryWorkout } from "@/lib/workout-history";
import { dayName, workoutDays, workoutWeek, workoutWeeksBack } from "@/lib/workout-log";
import { ExerciseStage, exerciseTone } from "./ExerciseStage";

const say = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("de-DE", options);
const SHORT = { day: "numeric", month: "short" } as const;
const sessions = (count: number) => `${count} ${count === 1 ? "Einheit" : "Einheiten"}`;

/** What one workout or several of the same exercise add up to, with the unit it is counted in. */
export function workoutAmount(exerciseId: string, count: number): string {
  const { unit } = historyExercise(exerciseId);
  const value = count.toLocaleString("de-DE");
  if (unit === "seconds") return `${value} Sek.`;
  return unit === "reps" ? `${value} Wdh.` : value;
}

/** Which exercise the history is about. Each has its colour, the same as in its bars. */
export function ExerciseChips({
  exercises,
  total,
  chosen,
  onChoose,
}: {
  exercises: { id: string; sessions: number }[];
  total: number;
  chosen: string;
  onChoose: (id: string) => void;
}) {
  return (
    <div className="workout-chips" role="group" aria-label="Trainings nach Übung filtern">
      <button type="button" aria-pressed={chosen === "all"} onClick={() => onChoose("all")}>
        Alle <small>{total}</small>
      </button>
      {exercises.map(({ id, sessions: count }) => (
        <button
          key={id}
          type="button"
          aria-pressed={chosen === id}
          onClick={() => onChoose(id)}
          {...exerciseTone(id)}
        >
          <i aria-hidden="true" />
          {historyExercise(id).name} <small>{count}</small>
        </button>
      ))}
    </div>
  );
}

/** Seven days as bars one can touch. For all exercises a bar is made of its exercises. */
export function WorkoutWeek({
  rows,
  exercise,
  today,
  picked,
  onPick,
}: {
  rows: readonly HistoryWorkout[];
  exercise: string;
  today: string;
  picked: string | null;
  onPick: (day: string | null) => void;
}) {
  const [weeks, setWeeks] = useState(0);
  const saved = workoutDays(rows);
  const most = workoutWeeksBack(saved.at(-1)?.day, today);
  const visibleWeeks = Math.min(weeks, most);
  const week = workoutWeek(today, visibleWeeks);
  const all = exercise === "all";

  const bars = week.map((day) => {
    const own = saved.find((one) => one.day === day)?.rows ?? [];
    const parts = new Map<string, number>();
    for (const row of own)
      parts.set(
        row.exercise_id,
        (parts.get(row.exercise_id) ?? 0) + (all ? 1 : Math.max(0, row.count || 0)),
      );
    return {
      day,
      parts: [...parts],
      value: [...parts.values()].reduce((sum, one) => sum + one, 0),
    };
  });
  const top = Math.max(1, ...bars.map(({ value }) => value));
  const text = (value: number) => (all ? sessions(value) : workoutAmount(exercise, value));
  const total = bars.reduce((sum, { value }) => sum + value, 0);
  const active = bars.filter(({ value }) => value > 0).length;
  const go = (step: number) => {
    feedbackTap();
    onPick(null);
    setWeeks(visibleWeeks + step);
  };

  return (
    <div className="workout-week" {...(all ? {} : exerciseTone(exercise))}>
      <header>
        <p>
          <strong>{text(total)}</strong>
          <span>
            {visibleWeeks === 0
              ? "in den letzten 7 Tagen"
              : `${say(week[0], SHORT)} bis ${say(week[6], SHORT)}`}
            {total > 0 && ` an ${active} ${active === 1 ? "Tag" : "Tagen"}`}
          </span>
        </p>
        <button
          type="button"
          aria-label="Eine Woche früher"
          disabled={visibleWeeks >= most}
          onClick={() => go(1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Eine Woche später"
          disabled={visibleWeeks === 0}
          onClick={() => go(-1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </header>
      <ul key={`${exercise}:${visibleWeeks}`} aria-label="Trainings der Woche nach Tag">
        {bars.map(({ day, parts, value }, index) => (
          <li key={day}>
            <button
              type="button"
              aria-pressed={day === picked}
              aria-label={`${say(day, { weekday: "long", day: "numeric", month: "long" })}: ${value > 0 ? text(value) : "kein Training"}`}
              onClick={() => {
                feedbackTap();
                onPick(day === picked ? null : day);
              }}
            >
              <b aria-hidden="true">{value > 0 && value.toLocaleString("de-DE")}</b>
              <span
                style={{ "--share": value / top, "--i": index } as CSSProperties}
                data-some={value > 0 || undefined}
              >
                {parts.map(([id, part]) => {
                  const tone = exerciseTone(id);
                  return <i key={id} {...tone} style={{ ...tone.style, flexGrow: part }} />;
                })}
              </span>
              <span>{say(day, { weekday: "short" })}</span>
              <small>{Number(day.slice(8))}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Asks in the row itself: a deleted workout cannot be brought back. */
function Ask({
  name,
  busy,
  onKeep,
  onRemove,
}: {
  name: string;
  busy: boolean;
  onKeep: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="workout-ask" role="group" aria-label={`${name} löschen?`}>
      <p>Für immer löschen?</p>
      <button type="button" autoFocus disabled={busy} onClick={onKeep}>
        Behalten
      </button>
      <button type="button" data-tone="danger" disabled={busy} onClick={onRemove}>
        {busy ? "Löscht …" : "Löschen"}
      </button>
    </div>
  );
}

const FIRST_DAYS = 4;

/** Every saved workout under its day. */
export function WorkoutDays({
  rows,
  today,
  noteOf,
  removing,
  onRemove,
  onCopy,
}: {
  rows: readonly HistoryWorkout[];
  today: string;
  noteOf: (id: string) => string;
  removing: string | null;
  onRemove: (id: string) => Promise<void>;
  onCopy: (day: string) => void;
}) {
  const [shown, setShown] = useState(FIRST_DAYS);
  const [asking, setAsking] = useState<string | null>(null);
  const days = workoutDays(rows);
  const keep = (id: string) => {
    setAsking(null);
    requestAnimationFrame(() => document.getElementById(`workout-remove-${id}`)?.focus());
  };

  return (
    <>
      <ol className="workout-days">
        {days.slice(0, shown).map(({ day, rows: saved }) => (
          <li key={day}>
            <header>
              <h4>
                <time dateTime={day}>{dayName(day, today)}</time>
              </h4>
              <span>{sessions(saved.length)}</span>
              <button
                type="button"
                data-round
                aria-label={`Tageszusammenfassung kopieren: ${dayName(day, today)}`}
                title="Tageszusammenfassung kopieren"
                onClick={() => onCopy(day)}
              >
                <Copy aria-hidden="true" />
              </button>
            </header>
            <ul>
              {saved.map((row) => {
                const { name } = historyExercise(row.exercise_id);
                const time = new Date(row.created_at).toLocaleTimeString("de-DE", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const note = noteOf(row.id);
                return (
                  <li
                    key={row.id}
                    data-figure-card=""
                    data-leaving={removing === row.id || undefined}
                    {...exerciseTone(row.exercise_id)}
                  >
                    <ExerciseStage id={row.exercise_id} />
                    <p>
                      <strong>{name}</strong>
                      <span>
                        {time} Uhr{note && ` · ${note}`}
                      </span>
                    </p>
                    <b>{workoutAmount(row.exercise_id, row.count)}</b>
                    <button
                      id={`workout-remove-${row.id}`}
                      type="button"
                      data-round
                      aria-label={`${name} von ${dayName(day, today)}, ${time} Uhr, löschen`}
                      aria-expanded={asking === row.id}
                      disabled={removing !== null}
                      onClick={() => setAsking(asking === row.id ? null : row.id)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                    {asking === row.id && (
                      <Ask
                        name={name}
                        busy={removing === row.id}
                        onKeep={() => keep(row.id)}
                        onRemove={() => void onRemove(row.id).then(() => setAsking(null))}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {days.length > shown && (
        <button
          type="button"
          className="workout-more"
          onClick={() => setShown((count) => count + 14)}
        >
          Frühere Tage zeigen
        </button>
      )}
    </>
  );
}
