import { useState } from "react";
import { historyExercise, type HistoryWorkout } from "@/lib/workout-history";
import { difference, muscleSessions, yearSummary } from "@/lib/training-review";
function describe(row: HistoryWorkout) {
  const exercise = historyExercise(row.exercise_id);
  const amount =
    exercise.unit === "seconds"
      ? row.count + " s"
      : exercise.unit === "reps"
        ? row.count + " Wdh."
        : "Einheit unbekannt";
  return exercise.name + " · " + amount + " · " + new Date(row.created_at).toLocaleString("de-DE");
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
  const delta = b ? difference(a, b) : null;
  return (
    <details className="alo-fold min-w-0 text-sm">
      <summary>Einheiten vergleichen und Muskelgruppen</summary>
      {b ? (
        <div className="grid min-w-0 gap-2">
          {[a, b].map((row, i) => (
            <label key={i} className="grid min-w-0 gap-1">
              {i ? "Vergleich" : "Ausgangspunkt"}
              <select
                className="min-h-11 w-full min-w-0 rounded-xl bg-background p-2"
                value={row.id}
                onChange={(event) => (i ? setSecond : setFirst)(event.target.value)}
              >
                {rows.map((item) => (
                  <option key={item.id} disabled={i === 1 && item.id === a.id} value={item.id}>
                    {describe(item)}
                  </option>
                ))}
              </select>
              <span>{describe(row)}</span>
            </label>
          ))}
          <p role="status">
            {delta === null
              ? "Eine Differenz gibt es nur für dieselbe Übung mit bekannter Einheit."
              : "Differenz " +
                (delta > 0 ? "+" : "") +
                delta +
                (historyExercise(a.exercise_id).unit === "seconds"
                  ? " Sekunden"
                  : " Wiederholungen")}
          </p>
        </div>
      ) : (
        <p>Ab zwei Einheiten kannst du vergleichen.</p>
      )}
      <h3 className="mt-4 font-semibold">Muskelgruppen im gewählten Zeitraum</h3>
      <p className="text-xs text-muted-foreground">
        Geschätzte Zuordnung für fünf Grundübungen. Eine Einheit kann mehrere Gruppen ansprechen.
      </p>
      {muscles.length === 0 && <p>Keine zuordenbaren Einheiten.</p>}
      {muscles.map(([name, count]) => (
        <label key={name} className="my-2 grid gap-1">
          {name} · {count} von {rows.length}
          <meter className="w-full" value={count} max={rows.length} />
        </label>
      ))}
      {year ? (
        <section className="mt-4">
          <h3 className="font-semibold">Dein Trainingsjahr {year.year} bis heute</h3>
          <p>
            {year.sessions} Einheiten an {year.activeDays} Tagen
          </p>
          <ol className="my-3 grid grid-cols-3 gap-2">
            {year.months.slice(0, new Date().getMonth() + 1).map((count, index) => (
              <li className="rounded-lg bg-background p-2" key={index}>
                {new Date(year.year, index, 1).toLocaleDateString("de-DE", { month: "short" })} ·{" "}
                {count}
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
        <p className="mt-3">Für den Jahresrückblick den Zeitraum „366 Tage“ wählen.</p>
      )}
    </details>
  );
}
