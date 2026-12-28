import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadTodayPushups } from "@/lib/daily-goal";
import { getTrainingWeekBounds, localDateKey } from "@/lib/training-dates";
import { liveStreak } from "@/lib/training-streak";
import { EMPTY_HOME_PROFILE, loadHomeProfile, type HomeProfile } from "@/lib/home-profile";
import { cachedRead, HOME_DATA_CACHE_TTL_MS, onForgottenReads } from "@/lib/cached-read";
import { parseHealthTodayRow, type HomeHealthToday } from "@/lib/home-day-widgets";

type HomeDayDataOptions = Readonly<{
  fallbackName?: string | null;
}>;

/** Best-effort real data for the "Dein Tag" card; shared cached profile reads. */
export function useHomeDayData(
  userId: string,
  options: HomeDayDataOptions = {},
): {
  /** False until the first answers are in; the other values are placeholders until then. */
  ready: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  healthToday: HomeHealthToday | null;
  /** Days in a row; 0 once the run is broken. */
  streak: number;
  trainedToday: boolean;
  /** Saved trainings of all exercises since Monday. */
  weeklyWorkouts: number | null;
  /** Push-ups of the local day; null when they could not be read. */
  dailyReps: number | null;
  dailyGoal: number;
} {
  const [profile, setProfile] = useState<HomeProfile>(EMPTY_HOME_PROFILE);
  const [healthToday, setHealthToday] = useState<HomeHealthToday | null>(null);
  const [weeklyWorkouts, setWeeklyWorkouts] = useState<number | null>(null);
  const [dailyReps, setDailyReps] = useState<number | null>(null);
  const [dailyGoal, setDailyGoal] = useState(0);
  const [ready, setReady] = useState(false);
  // Counts up when a goal or a training was saved, so that an open card follows at once.
  const [savedChanges, setSavedChanges] = useState(0);
  useEffect(() => onForgottenReads(() => setSavedChanges((n) => n + 1)), []);

  useEffect(() => {
    setProfile(EMPTY_HOME_PROFILE);
    setHealthToday(null);
    setWeeklyWorkouts(null);
    setDailyReps(null);
    setDailyGoal(0);
    setReady(false);
  }, [userId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const now = new Date();
      const today = localDateKey(now);
      const week = getTrainingWeekBounds(now);
      const [health, workouts, daily, profileData] = await Promise.all([
        supabase
          .from("health_entries")
          .select("day, steps, active_kcal, sleep_min")
          .eq("user_id", userId)
          .eq("day", today)
          .maybeSingle(),
        supabase
          .from("workouts")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", week.startInclusive)
          .lt("created_at", week.endExclusive),
        cachedRead(`alo-home-daily:${userId}:${today}`, HOME_DATA_CACHE_TTL_MS, () =>
          loadTodayPushups(userId, now),
        ).catch(() => null),
        cachedRead(`alo-home-profile:${userId}`, HOME_DATA_CACHE_TTL_MS, () =>
          loadHomeProfile(userId, options.fallbackName ?? null),
        ).catch(() => EMPTY_HOME_PROFILE),
      ]);
      if (active) setHealthToday(health.error ? null : parseHealthTodayRow(health.data));
      if (active) setWeeklyWorkouts(workouts.error ? null : (workouts.count ?? 0));
      if (active) setDailyReps(daily);
      if (active) {
        setDailyGoal(profileData.daily_goal ?? 0);
        setProfile(profileData);
        setReady(true);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, savedChanges]);

  const { days: streak, trainedToday } = liveStreak(profile);
  return {
    ready,
    displayName: profile.display_name,
    avatarUrl: profile.avatar_url,
    healthToday,
    streak,
    trainedToday,
    weeklyWorkouts,
    dailyReps,
    dailyGoal,
  };
}
