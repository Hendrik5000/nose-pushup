import { supabase } from "@/integrations/supabase/client";
import { forgetCachedReads } from "@/lib/cached-read";
import { countTrainingDayReps, getTrainingDayBounds } from "@/lib/training-dates";

export const DAILY_GOAL_MIN = 5;
export const DAILY_GOAL_MAX = 500;
export const DAILY_GOAL_STEP = 5;

/** A goal as somebody types it; null when it is not a whole number in the allowed range. */
export function parseDailyGoal(value: string): number | null {
  if (!/^\d{1,4}$/.test(value.trim())) return null;
  const goal = Number(value);
  return goal >= DAILY_GOAL_MIN && goal <= DAILY_GOAL_MAX ? goal : null;
}

/** The next round number up or down, so that 42 goes to 45 or 40. */
export function stepDailyGoal(goal: number, direction: 1 | -1): number {
  const steps = goal / DAILY_GOAL_STEP;
  const next = direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
  return Math.min(DAILY_GOAL_MAX, Math.max(DAILY_GOAL_MIN, next * DAILY_GOAL_STEP));
}

/**
 * Push-ups saved on the local calendar day: what the daily goal counts, on every screen.
 * `daily_stats.total_reps` is not usable for this. It adds up all exercises, including the seconds
 * of a plank, and changes day at midnight UTC.
 */
export async function loadTodayPushups(userId: string, now = new Date()): Promise<number> {
  const { startInclusive, endExclusive } = getTrainingDayBounds(now);
  const { data, error } = await supabase
    .from("workouts")
    .select("count, created_at")
    .eq("user_id", userId)
    .eq("exercise_id", "pushup")
    .gte("created_at", startInclusive)
    .lt("created_at", endExclusive);
  if (error) throw error;
  return countTrainingDayReps(data ?? [], now);
}

export async function saveDailyGoal(userId: string, goal: number): Promise<void> {
  const { error } = await supabase.from("profiles").update({ daily_goal: goal }).eq("id", userId);
  if (error) throw error;
  forgetCachedReads(`alo-home-profile:${userId}`);
}
