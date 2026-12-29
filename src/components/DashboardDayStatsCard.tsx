// Alo 1.270: Kennzahlen-Widget „Dein Tag" — ausschließlich echte Werte aus
// useHomeDayData (Profile + Health + Training). Was nicht geladen werden
// kann, bleibt ehrlich „—" statt einer Schätzung.

import { Link } from "@tanstack/react-router";
import { Activity, Flame, Target } from "lucide-react";
import { useGoalMoment } from "@/hooks/useGoalMoment";
import { useHomeDayData } from "@/hooks/useHomeDayData";

export function DashboardDayStatsCard({ userId }: { userId: string }) {
  const { dailyReps, dailyGoal, streak, weeklyWorkouts } = useHomeDayData(userId);
  const goal = dailyGoal > 0 ? dailyGoal : null;
  const reps = dailyReps ?? null;
  const goalReached = goal !== null && reps !== null && reps >= goal;
  useGoalMoment(
    "pushups",
    goal === null || reps === null ? null : goalReached,
    "Tagesziel erreicht!",
  );
  const goalProgress =
    goal !== null && reps !== null
      ? Math.max(0, Math.min(100, Math.round((reps / goal) * 100)))
      : null;

  return (
    <section
      className="overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-card via-card/90 to-primary/10 p-4"
      aria-label="Deine Kennzahlen heute"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Activity aria-hidden="true" className="size-4" />
          </span>
          Dein Tag
        </h2>
        <Link
          to="/training"
          className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
        >
          Training öffnen
        </Link>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
          <dt className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Target aria-hidden="true" className="size-3 text-primary" />
            Heute
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {reps === null ? "—" : goal !== null ? `${reps} / ${goal}` : `${reps}`}
            {goalReached && <span className="sr-only"> (Tagesziel erreicht)</span>}
          </dd>
        </div>
        <div className="rounded-xl border border-accent/30 bg-accent/20 p-3">
          <dt className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Flame aria-hidden="true" className="size-3 text-accent-foreground" />
            Serie
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {streak > 0 ? `${streak} ${streak === 1 ? "Tag" : "Tage"}` : "—"}
          </dd>
        </div>
        <div className="rounded-xl border border-secondary/50 bg-secondary/40 p-3">
          <dt className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Activity aria-hidden="true" className="size-3 text-secondary-foreground" />
            Woche
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {weeklyWorkouts === null ? "—" : `${weeklyWorkouts}×`}
            {weeklyWorkouts !== null && <span className="sr-only"> trainiert</span>}
          </dd>
        </div>
      </dl>

      {goalProgress !== null && goal !== null && reps !== null && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
            <span className="font-medium text-muted-foreground">Tagesziel · Liegestütze</span>
            <span className="font-semibold tabular-nums text-primary">{goalProgress} %</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={goalProgress}
            aria-valuetext={`${reps} von ${goal} Liegestützen, ${goalProgress} %`}
            aria-label="Fortschritt zum Tagesziel"
            className="h-2 w-full overflow-hidden rounded-full bg-secondary/60"
          >
            <div
              data-fill
              aria-hidden="true"
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${goalProgress}%` }}
            />
          </div>
        </div>
      )}

      <p className="mt-2 text-[11px] text-muted-foreground">
        {goalReached
          ? "Tagesziel erreicht — stark!"
          : goal === null
            ? "Kein Tagesziel gesetzt — du kannst es im Training festlegen."
            : "Zum Ziel zählen Liegestütze, zur Woche alle Trainings seit Montag."}
      </p>
    </section>
  );
}
