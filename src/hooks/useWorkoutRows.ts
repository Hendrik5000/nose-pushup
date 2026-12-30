import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cachedRead, HOME_DATA_CACHE_TTL_MS, onForgottenReads } from "@/lib/cached-read";
import {
  loadWorkoutHistory,
  workoutHistoryStartDay,
  type HistoryWorkout,
  type WorkoutHistoryRange,
} from "@/lib/workout-history";

/** The saved trainings of a person. Null while they load, "failed" when nobody can say. */
export function useWorkoutRows(
  userId: string,
  days: WorkoutHistoryRange,
): { rows: HistoryWorkout[] | "failed" | null; retry: () => void } {
  const [state, setState] = useState<{ key: string; rows: HistoryWorkout[] | "failed" } | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => onForgottenReads(() => setAttempt((count) => count + 1)), []);
  const key = `alo-home-rows:${userId}:${days}`;
  useEffect(() => {
    let active = true;
    const from = new Date(`${workoutHistoryStartDay(days)}T00:00:00`).toISOString();
    cachedRead(key, HOME_DATA_CACHE_TTL_MS, async () => {
      const rows = await loadWorkoutHistory((first, last) =>
        supabase
          .from("workouts")
          .select("id, created_at, exercise_id, count")
          .eq("user_id", userId)
          .gte("created_at", from)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(first, last),
      );
      return rows ?? [];
    }).then(
      (rows) => active && setState({ key, rows }),
      () => active && setState({ key, rows: "failed" }),
    );
    return () => {
      active = false;
    };
  }, [userId, days, key, attempt]);
  return {
    rows: state?.key === key ? state.rows : null,
    retry: () => setAttempt((count) => count + 1),
  };
}
