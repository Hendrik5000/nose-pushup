import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadTodayPushups } from "@/lib/daily-goal";
import { getTrainingWeekBounds, localDateKey } from "@/lib/training-dates";
import { liveStreak } from "@/lib/training-streak";
import { EMPTY_HOME_PROFILE, loadHomeProfile, type HomeProfile } from "@/lib/home-profile";
import { cachedRead, HOME_DATA_CACHE_TTL_MS, onForgottenReads } from "@/lib/cached-read";
import { parseHealthTodayRow, type HomeHealthToday } from "@/lib/home-day-widgets";
import { pageKeeper, recallPage } from "@/lib/page-memory";

type HomeDayDataOptions = Readonly<{
  fallbackName?: string | null;
}>;

type HomeDay = {
  profile: HomeProfile;
  healthToday: HomeHealthToday | null;
  weeklyWorkouts: number | null;
  dailyReps: number | null;
};

const NO_DAY: HomeDay = {
  profile: EMPTY_HOME_PROFILE,
  healthToday: null,
  weeklyWorkouts: null,
  dailyReps: null,
};

const SHARED_READ_MS = 1_000;

const homeDaySlot = (userId: string) => `home-day:${userId}:${localDateKey(new Date())}`;

/** Each part stands alone: what could not be read is null and does not take the rest away. */
async function readHomeDay(userId: string, fallbackName: string | null): Promise<HomeDay> {
  const now = new Date();
  const today = localDateKey(now);
  const week = getTrainingWeekBounds(now);
  const [health, workouts, dailyReps, profile] = await Promise.all([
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
      loadHomeProfile(userId, fallbackName),
    ).catch(() => EMPTY_HOME_PROFILE),
  ]);
  return {
    profile,
    healthToday: health.error ? null : parseHealthTodayRow(health.data),
    weeklyWorkouts: workouts.error ? null : (workouts.count ?? 0),
    dailyReps,
  };
}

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
  const [day, setDay] = useState(() => recallPage<HomeDay>(homeDaySlot(userId)));
  // Counts up when a goal or a training was saved, so that an open card follows at once.
  const [savedChanges, setSavedChanges] = useState(0);
  useEffect(() => onForgottenReads(() => setSavedChanges((n) => n + 1)), []);

  useEffect(() => {
    const slot = homeDaySlot(userId);
    setDay(recallPage<HomeDay>(slot));
    const keep = pageKeeper(slot);
    let active = true;
    // Several cards of one screen ask at the same moment; they share one answer.
    void cachedRead(`alo-home-day:${slot}:${savedChanges}`, SHARED_READ_MS, () =>
      readHomeDay(userId, options.fallbackName ?? null),
    ).then((next) => {
      keep(next);
      if (active) setDay(next);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, savedChanges]);

  const { profile, healthToday, weeklyWorkouts, dailyReps } = day ?? NO_DAY;
  const { days: streak, trainedToday } = liveStreak(profile);
  return {
    ready: day !== null,
    displayName: profile.display_name,
    avatarUrl: profile.avatar_url,
    healthToday,
    streak,
    trainedToday,
    weeklyWorkouts,
    dailyReps,
    dailyGoal: profile.daily_goal ?? 0,
  };
}
