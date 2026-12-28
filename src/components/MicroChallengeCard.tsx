import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { lazyPart } from "@/components/alo/lazy-part";
import { SocialArea } from "@/components/social/SocialArea";
import { supabase } from "@/integrations/supabase/client";
import {
  generateMicroChallenge,
  computeProgress,
  type MicroChallenge,
} from "@/lib/micro-challenge";
import type { ReadinessLevel } from "@/lib/readiness";

type Props = {
  userId: string | null;
  pushupBest: number;
  dailyGoal: number;
  todayReps: number;
  streak: number;
  readinessLevel: ReadinessLevel;
  /** Optional plank best in seconds. */
  plankBest?: number;
  /** The profile is loaded, so the goal of the day will not change any more. */
  bonusReady?: boolean;
};

const MicroChallengeBonus = lazyPart(
  () => import("./social/MicroChallengeBonus").then((part) => part.MicroChallengeBonus),
  { fallback: () => null },
);

export function MicroChallengeCard({
  userId,
  pushupBest,
  dailyGoal,
  todayReps,
  streak,
  readinessLevel,
  plankBest,
  bonusReady = false,
}: Props) {
  const [workouts, setWorkouts] = useState<{ owner: string; count: number } | null>(null);
  const todayWorkouts = workouts?.owner === userId ? workouts.count : 0;

  const challenge: MicroChallenge = useMemo(
    () =>
      generateMicroChallenge({
        pushupBest,
        dailyGoal,
        todayReps,
        todayWorkouts,
        streak,
        readinessLevel,
        plankBest,
      }),
    [pushupBest, dailyGoal, todayReps, todayWorkouts, streak, readinessLevel, plankBest],
  );

  // Load today's workout count (any exercise)
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { count } = await supabase
        .from("workouts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", `${today}T00:00:00.000Z`)
        .lte("created_at", `${today}T23:59:59.999Z`);
      if (!cancelled) setWorkouts({ owner: userId, count: count ?? 0 });
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, todayReps]); // re-check when reps change (proxy for new workout)

  // Local progress is motivational only. Profile XP belongs to server-side awards.
  const progress = computeProgress(challenge, { todayReps, todayWorkouts });
  const pct = Math.min(100, Math.round((progress / challenge.target) * 100));
  const done = progress >= challenge.target;

  const difficultyLabel =
    challenge.difficulty === "easy"
      ? "Leicht"
      : challenge.difficulty === "medium"
        ? "Mittel"
        : "Schwer";

  const unitLabel =
    challenge.unit === "reps" ? "Reps" : challenge.unit === "seconds" ? "Sek." : "Workout";

  return (
    <section
      className={`mt-4 overflow-hidden rounded-3xl border p-4 backdrop-blur transition ${
        done ? "border-primary/40 bg-primary/10" : "border-border bg-card/60"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <EmojiIcon value={challenge.icon} className="h-7 w-7" />
          <div>
            <div className="text-xs font-medium text-muted-foreground">Micro-Challenge · Heute</div>
            <h2 className="mt-0.5 text-base font-semibold text-foreground">{challenge.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {challenge.description}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="rounded-full border border-border bg-secondary px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {difficultyLabel}
          </div>
        </div>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          data-fill
          className={`h-full rounded-full transition-all duration-500 ${
            done ? "bg-primary" : "bg-primary/70"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
        <span className="tabular-nums">
          {progress} / {challenge.target} {unitLabel}
        </span>
        <span>{done ? "✓ Geschafft" : `${pct}%`}</span>
      </div>

      {bonusReady && workouts?.owner === userId && (
        <SocialArea>
          <MicroChallengeBonus
            key={userId}
            unit={challenge.unit}
            target={challenge.target}
            todayReps={todayReps}
            todayWorkouts={todayWorkouts}
          />
        </SocialArea>
      )}

      {done ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-3 py-2.5">
          <div className="text-sm font-medium text-foreground">Challenge abgeschlossen</div>
          <EmojiIcon value="🎉" className="h-5 w-5" />
        </div>
      ) : (
        <div className="mt-3">
          {challenge.exerciseId ? (
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: challenge.exerciseId }}
              search={challenge.exerciseId === "pushup" ? { mode: "nose" as const } : undefined}
              className="flex w-full items-center justify-center rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition active:scale-[0.98]"
            >
              Challenge starten →
            </Link>
          ) : (
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: "pushup" }}
              search={{ mode: "nose" }}
              className="flex w-full items-center justify-center rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition active:scale-[0.98]"
            >
              Irgendein Workout starten →
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
