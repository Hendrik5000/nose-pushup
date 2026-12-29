import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { localDateKey } from "@/lib/training-dates";
import { pageKeeper, recallPage } from "@/lib/page-memory";
import {
  computeReadiness,
  recordReadiness,
  readinessHistory,
  type Readiness,
} from "@/lib/readiness";

type DaySigns = {
  sleepMin: number | null;
  steps: number | null;
  workoutsLast7Days: number | null;
  asOf: string;
};

async function readDaySigns(userId: string, now: Date): Promise<DaySigns> {
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
  const [{ data: today, error }, workouts] = await Promise.all([
    supabase
      .from("health_entries")
      .select("sleep_min, steps")
      .eq("user_id", userId)
      .eq("day", localDateKey(now))
      .maybeSingle(),
    supabase
      .from("workouts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", sevenDaysAgo)
      .lte("created_at", now.toISOString()),
  ]);
  const slept = error ? null : (today?.sleep_min ?? null);
  return {
    sleepMin: slept !== null && slept > 0 && slept <= 1440 ? slept : null,
    steps: error ? null : (today?.steps ?? null),
    workoutsLast7Days: workouts.error ? null : (workouts.count ?? 0),
    asOf: now.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }),
  };
}

export function useReadiness({
  userId,
  streak,
  onReadinessChange,
}: {
  userId: string;
  streak: number;
  onReadinessChange?: (readiness: Readiness) => void;
}) {
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [history, setHistory] = useState<{ day: string; score: number }[]>([]);
  const [signs, setSigns] = useState<DaySigns | null>(null);

  useEffect(() => {
    let active = true;
    const now = new Date();
    const memorySlot = `readiness:${userId}:${localDateKey(now)}`;
    setSigns(recallPage<DaySigns>(memorySlot));
    const keep = pageKeeper(memorySlot);
    void readDaySigns(userId, now)
      .then((next) => {
        keep(next);
        if (active) setSigns(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);

  // Kept apart from the reading: the streak arrives later and must not ask the server again.
  useEffect(() => {
    if (!signs) {
      setReadiness(null);
      setHistory(readinessHistory(userId));
      return;
    }
    const result = computeReadiness({
      sleepMin: signs.sleepMin,
      steps: signs.steps,
      workoutsLast7Days: signs.workoutsLast7Days,
      streak,
    });
    if (result.available) recordReadiness(result.score, userId);
    setHistory(readinessHistory(userId));
    setReadiness(result);
    onReadinessChange?.(result);
  }, [userId, signs, streak, onReadinessChange]);

  return { readiness, history, asOf: signs?.asOf ?? null };
}
