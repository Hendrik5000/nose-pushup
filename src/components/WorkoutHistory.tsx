import { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { LoadPlace, LoadProblem } from "@/components/alo/LoadProblem";
import { supabase } from "@/integrations/supabase/client";
import { localDateKey } from "@/lib/training-dates";
import { readWorkoutMetadata } from "@/lib/workout-session";
import {
  filterWorkoutHistory,
  formatWorkoutDaySummary,
  historyExercise,
  loadWorkoutHistory,
  serializeWorkoutHistoryCsv,
  summarizeWorkoutActivityByDay,
  summarizeWorkoutDays,
  workoutActivityUnit,
  workoutHistoryStartDay,
  type HistoryWorkout,
  type WorkoutHistoryRange,
} from "@/lib/workout-history";
import { searchWorkouts } from "@/lib/workout-log";
import { TrainingReview } from "./TrainingReview";
import { TrainingStudio } from "./TrainingStudio";
import { RecordHistory } from "./training/RecordHistory";
import { ActivityCalendar } from "./training/ActivityCalendar";
import { useWorkoutRemoval } from "./training/use-workout-removal";
import { ExerciseChips, WorkoutDays, WorkoutWeek } from "./training/WorkoutLog";
import "./training/workout-log.css";

/** Without a search a short list is read faster than it is searched. */
const SEARCH_FROM = 8;

/** The one training history of Alo: the same in Training and in the settings. */
export function WorkoutHistory({ userId }: { userId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [rangeDays, setRangeDays] = useState<WorkoutHistoryRange>(35);
  const [exerciseFilter, setExerciseFilter] = useState("all");
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [history, setHistory] = useState<{
    ownerId: string;
    status: "loading" | "ready" | "error";
    rows: HistoryWorkout[];
  }>({ ownerId: userId, status: "loading", rows: [] });

  useEffect(() => {
    let cancelled = false;
    setHistory({ ownerId: userId, status: "loading", rows: [] });
    if (!userId) return;
    void (async () => {
      const fromDate = workoutHistoryStartDay(rangeDays);
      const until = new Date().toISOString();
      try {
        const rows = await loadWorkoutHistory(
          (from, to) =>
            supabase
              .from("workouts")
              .select("id, created_at, exercise_id, count")
              .eq("user_id", userId)
              .gte("created_at", new Date(fromDate + "T00:00:00").toISOString())
              .lte("created_at", until)
              .order("created_at", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          () => cancelled,
        );
        if (!cancelled && rows !== null) setHistory({ ownerId: userId, status: "ready", rows });
      } catch {
        if (!cancelled) setHistory({ ownerId: userId, status: "error", rows: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, attempt, rangeDays]);

  // Ownership is checked during render, before a changed user's effect runs.
  const loading = history.ownerId !== userId || history.status === "loading";
  const loadError = history.ownerId === userId && history.status === "error";
  const recentWorkouts =
    history.ownerId === userId && history.status === "ready" ? history.rows : [];
  const { removing, message, removeWorkout } = useWorkoutRemoval({
    userId,
    rows: recentWorkouts,
    onRemoved: (id) =>
      setHistory((current) => ({ ...current, rows: current.rows.filter((row) => row.id !== id) })),
  });

  const today = localDateKey(new Date());
  const counts = new Map<string, number>();
  for (const { exercise_id } of recentWorkouts)
    counts.set(exercise_id, (counts.get(exercise_id) ?? 0) + 1);
  const exercises = [...counts]
    .map(([id, sessions]) => ({ id, sessions }))
    .sort(
      (a, b) =>
        b.sessions - a.sessions ||
        historyExercise(a.id).name.localeCompare(historyExercise(b.id).name, "de"),
    );
  // The last workout of an exercise can be gone while its filter is still on.
  const exercise = counts.has(exerciseFilter) ? exerciseFilter : "all";
  const filteredSessions = filterWorkoutHistory(recentWorkouts, exercise);
  const listed = searchWorkouts(filteredSessions, query).filter(
    (row) => !picked || localDateKey(new Date(row.created_at)) === picked,
  );

  const rangeControl = (
    <label className="workout-range">
      <span className="sr-only">Zeitraum</span>
      <select
        aria-label="Zeitraum für Trainingsverlauf"
        value={rangeDays}
        onChange={(event) => {
          setPicked(null);
          setRangeDays(Number(event.target.value) as WorkoutHistoryRange);
        }}
      >
        <option value={35}>35 Tage</option>
        <option value={90}>90 Tage</option>
        <option value={180}>180 Tage</option>
        <option value={366}>366 Tage</option>
      </select>
    </label>
  );
  const copyDay = async (day: string) => {
    const summaries = summarizeWorkoutDays(filteredSessions).filter((one) => one.day === day);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(summaries.map(formatWorkoutDaySummary).join("\n"));
      setCopyStatus("Tageszusammenfassung kopiert.");
    } catch {
      setCopyStatus("Kopieren ist in diesem Browser nicht verfügbar.");
    }
  };
  const noteOf = (id: string) => {
    try {
      const saved = readWorkoutMetadata(window.localStorage, userId, id);
      if (saved) return saved.partial ? "Teiltraining" : "Plan abgeschlossen";
    } catch {
      // Browsers may deny access to localStorage entirely; history still works.
    }
    return "";
  };
  const downloadCsv = () => {
    const blob = new Blob(["\uFEFF", serializeWorkoutHistoryCsv(filteredSessions)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `alo-trainingsverlauf-${rangeDays}-tage.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  if (loading)
    return (
      <div className="workout-history">
        <div className="workout-top">{rangeControl}</div>
        <LoadPlace>Trainings werden geladen …</LoadPlace>
      </div>
    );
  if (loadError)
    return (
      <div className="workout-history">
        <div className="workout-top">{rangeControl}</div>
        <LoadProblem onRetry={() => setAttempt((value) => value + 1)}>
          Trainingsverlauf konnte nicht vollständig geladen werden.
        </LoadProblem>
      </div>
    );
  if (!recentWorkouts.length)
    return (
      <section className="workout-history">
        <div className="workout-top">
          <h3>Noch keine Daten</h3>
          {rangeControl}
        </div>
        <p>
          In den letzten {rangeDays} Tagen wurden keine Einheiten gefunden. Hier erscheinen deine
          letzten Trainings und dein Fortschritt.
        </p>
        <TrainingStudio userId={userId} rows={recentWorkouts} rangeDays={rangeDays} />
      </section>
    );

  return (
    <div className="workout-history">
      <div className="workout-top" data-filters="">
        {exercises.length > 1 && (
          <ExerciseChips
            exercises={exercises}
            total={recentWorkouts.length}
            chosen={exercise}
            onChoose={(id) => {
              setPicked(null);
              setExerciseFilter(id);
            }}
          />
        )}
        {rangeControl}
      </div>
      <div className="workout-charts">
        <WorkoutWeek
          rows={filteredSessions}
          exercise={exercise}
          today={today}
          picked={picked}
          onPick={setPicked}
        />
        <ActivityCalendar
          activity={summarizeWorkoutActivityByDay(filteredSessions, exercise)}
          exercise={exercise}
          unit={workoutActivityUnit(exercise)}
          today={today}
        />
      </div>

      <section className="workout-list" aria-label="Einzelne Trainings">
        <div className="workout-top">
          <h3>{picked ? "Gewählter Tag" : "Alle Trainings"}</h3>
          {(picked || query) && (
            <button
              type="button"
              className="workout-quiet"
              onClick={() => {
                setPicked(null);
                setQuery("");
              }}
            >
              Filter zurücksetzen
            </button>
          )}
        </div>
        {(recentWorkouts.length > SEARCH_FROM || query) && (
          <label className="workout-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              autoComplete="off"
              aria-label="Geladene Trainings durchsuchen"
              value={query}
              maxLength={80}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Übung oder Datum"
            />
          </label>
        )}
        <p role="status" className="workout-status">
          {message || copyStatus}
        </p>
        {listed.length === 0 && (
          <p className="workout-none">
            {picked
              ? "An diesem Tag ist kein Training gespeichert."
              : "Keine passenden Einheiten in den geladenen Trainings."}
          </p>
        )}
        <WorkoutDays
          key={`${exercise}:${rangeDays}`}
          rows={listed}
          today={today}
          noteOf={noteOf}
          removing={removing}
          onRemove={removeWorkout}
          onCopy={(day) => void copyDay(day)}
        />
        <button
          type="button"
          className="workout-quiet"
          disabled={filteredSessions.length === 0}
          onClick={downloadCsv}
        >
          <Download aria-hidden="true" />
          CSV herunterladen
        </button>
      </section>

      <div className="workout-more-about">
        <RecordHistory userId={userId} />
        <TrainingReview key={userId} rows={recentWorkouts} annual={rangeDays === 366} />
        <TrainingStudio userId={userId} rows={recentWorkouts} rangeDays={rangeDays} />
      </div>
    </div>
  );
}
