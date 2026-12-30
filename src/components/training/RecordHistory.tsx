import { Medal } from "lucide-react";
import { SettingsPlace } from "@/components/settings/SettingsPieces";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  historyExercise,
  loadWorkoutHistory,
  workoutRecords,
  type HistoryWorkout,
} from "@/lib/workout-history";

type Loaded = { ownerId: string; rows: HistoryWorkout[] | "failed" };

/** Earlier personal bests, worked out from every saved workout of the account. */
export function RecordHistory({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [exercise, setExercise] = useState("");
  const rows = loaded?.ownerId === userId ? loaded.rows : null;

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    setLoaded(null);
    loadWorkoutHistory(
      (from, to) =>
        supabase
          .from("workouts")
          .select("id, created_at, exercise_id, count")
          .eq("user_id", userId)
          .order("created_at")
          .order("id")
          .range(from, to),
      () => cancelled,
    ).then(
      (all) => !cancelled && all && setLoaded({ ownerId: userId, rows: all }),
      () => !cancelled && setLoaded({ ownerId: userId, rows: "failed" }),
    );
    return () => {
      cancelled = true;
    };
  }, [open, userId, attempt]);

  const all = Array.isArray(rows) ? rows : [];
  const exercises = [...new Set(all.map((row) => row.exercise_id))].sort((a, b) =>
    historyExercise(a).name.localeCompare(historyExercise(b).name, "de"),
  );
  const chosen = exercises.includes(exercise)
    ? exercise
    : exercises.includes("pushup")
      ? "pushup"
      : (exercises[0] ?? "");
  const records = workoutRecords(all, chosen);
  const unit = historyExercise(chosen).unit === "seconds" ? "Sek." : "Wdh.";

  return (
    <details
      className="settings-fold"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="settings-place">
        <SettingsPlace icon={Medal} turn={-160} title="Frühere Bestwerte">
          Wann du dich gesteigert hast
        </SettingsPlace>
      </summary>
      <div className="settings-fold-body">
        {rows === null && <LoadPlace count={2}>Bestwerte werden geladen…</LoadPlace>}
        {rows === "failed" && (
          <div role="alert">
            <p>Bestwerte konnten nicht geladen werden.</p>
            <button
              type="button"
              className="min-h-11 font-medium underline underline-offset-4"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Erneut versuchen
            </button>
          </div>
        )}
        {Array.isArray(rows) && !records.length && (
          <p className="text-muted-foreground">Noch keine gespeicherten Trainings.</p>
        )}
        {records.length > 0 && (
          <>
            <label className="flex min-h-11 items-center gap-2 text-muted-foreground">
              Übung
              <select
                aria-label="Bestwerte nach Übung"
                value={chosen}
                onChange={(event) => setExercise(event.target.value)}
                className="min-h-11 min-w-0 rounded-lg border border-border bg-background px-2 text-foreground"
              >
                {exercises.map((id) => (
                  <option key={id} value={id}>
                    {historyExercise(id).name}
                  </option>
                ))}
              </select>
            </label>
            <ol className="divide-y divide-border/60">
              {records.map((record) => (
                <li key={record.id} className="flex items-baseline justify-between gap-3 py-2">
                  <time dateTime={record.day} className="text-muted-foreground">
                    {new Date(`${record.day}T12:00:00`).toLocaleDateString("de-DE", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </time>
                  <span className="font-semibold tabular-nums">
                    {record.value.toLocaleString("de-DE")} {unit}
                    {record.before !== null && (
                      <span className="ml-2 font-normal text-muted-foreground">
                        +{(record.value - record.before).toLocaleString("de-DE")}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </details>
  );
}
