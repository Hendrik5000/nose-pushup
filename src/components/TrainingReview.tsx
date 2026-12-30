import { useState, type CSSProperties } from "react";
import { historyExercise, type HistoryWorkout } from "@/lib/workout-history";
import { difference, muscleSessions, yearSummary } from "@/lib/training-review";
import { ExerciseStage, exerciseTone } from "./training/ExerciseStage";
import "./training/training-review.css";

const amount = (row: HistoryWorkout) => {
  const { unit } = historyExercise(row.exercise_id);
  return unit === "seconds"
    ? `${row.count} s`
    : unit === "reps"
      ? `${row.count} Wdh.`
      : "Einheit unbekannt";
};
const when = (row: HistoryWorkout) => {
  const date = new Date(row.created_at);
  return date.toLocaleString("de-DE", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};
const describe = (row: HistoryWorkout) =>
  `${historyExercise(row.exercise_id).name} · ${amount(row)} · ${when(row)}`;

/** The second workout, told from the first one. */
function change(a: HistoryWorkout, b: HistoryWorkout) {
  const delta = difference(a, b);
  if (delta === null) return "Eine Differenz gibt es nur für dieselbe Übung mit bekannter Einheit.";
  if (!delta) return "Beide Male gleich viel.";
  const size = Math.abs(delta);
  const unit =
    historyExercise(a.exercise_id).unit === "seconds"
      ? size === 1
        ? "Sekunde"
        : "Sekunden"
      : size === 1
        ? "Wiederholung"
        : "Wiederholungen";
  return `${size} ${unit} ${delta > 0 ? "mehr" : "weniger"} als beim Ausgangspunkt`;
}

export function TrainingReview({ rows, annual }: { rows: HistoryWorkout[]; annual: boolean }) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  if (!rows.length) return null;
  // Two workouts of the same exercise can be compared, so that is what stands there at first.
  const before = rows.slice(1).find((row) => row.exercise_id === rows[0].exercise_id);
  const a = rows.find((row) => row.id === first) ?? before ?? rows[1] ?? rows[0];
  const b =
    rows.find((row) => row.id === second && row.id !== a.id) ?? rows.find((row) => row.id !== a.id);
  const muscles = muscleSessions(rows);
  const year = annual ? yearSummary(rows, new Date()) : null;
  return (
    <details className="alo-fold training-review min-w-0">
      <summary>Einheiten vergleichen und Muskelgruppen</summary>
      {b ? (
        <>
          <div className="review-pair">
            {[a, b].map((row, i) => (
              <label key={i} {...exerciseTone(row.exercise_id)}>
                <ExerciseStage id={row.exercise_id} />
                <small>{i ? "Vergleich" : "Ausgangspunkt"}</small>
                <strong>{amount(row)}</strong>
                <select
                  aria-label={i ? "Vergleich" : "Ausgangspunkt"}
                  value={row.id}
                  onChange={(event) => (i ? setSecond : setFirst)(event.target.value)}
                >
                  {rows.map((item) => (
                    <option key={item.id} disabled={i === 1 && item.id === a.id} value={item.id}>
                      {describe(item)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p role="status" className="review-result">
            {change(a, b)}
          </p>
        </>
      ) : (
        <p>Ab zwei Einheiten kannst du vergleichen.</p>
      )}
      <h3>Muskelgruppen im gewählten Zeitraum</h3>
      <p className="review-note">
        Geschätzte Zuordnung für fünf Grundübungen. Eine Einheit kann mehrere Gruppen ansprechen.
      </p>
      {muscles.length === 0 && <p>Keine zuordenbaren Einheiten.</p>}
      <ul className="review-muscles" {...exerciseTone(a.exercise_id)}>
        {muscles.map(([name, count]) => (
          <li key={name}>
            <span>{name}</span>
            <small>
              {count} von {rows.length}
            </small>
            <i
              aria-hidden="true"
              style={{ "--share": `${(count / rows.length) * 100}%` } as CSSProperties}
            />
          </li>
        ))}
      </ul>
      {year ? (
        <section>
          <h3>Dein Trainingsjahr {year.year} bis heute</h3>
          <p>
            {year.sessions} Einheiten an {year.activeDays} Tagen
          </p>
          <ol className="review-months">
            {year.months.slice(0, new Date().getMonth() + 1).map((count, index) => (
              <li key={index}>
                <small>
                  {new Date(year.year, index, 1).toLocaleDateString("de-DE", { month: "short" })}
                </small>
                <strong>{count}</strong>
              </li>
            ))}
          </ol>
          <a
            className="underline"
            download={`alo-training-${year.year}.json`}
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(year, null, 2))
            }
          >
            Jahresübersicht herunterladen
          </a>
        </section>
      ) : (
        <p className="review-note">Für den Jahresrückblick den Zeitraum „366 Tage“ wählen.</p>
      )}
    </details>
  );
}
