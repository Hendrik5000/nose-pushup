// Alo 1.270: Kennzahlen-Widget „Dein Tag" — ausschließlich echte Werte aus
// useHomeDayData (Profile + Health + Training). Was nicht geladen werden
// kann, bleibt ehrlich „—" statt einer Schätzung.

import { Link } from "@tanstack/react-router";
import { Activity, Flame, Target } from "lucide-react";
import { useHomeDayData } from "@/hooks/useHomeDayData";

export function DashboardDayStatsCard({ userId }: { userId: string }) {
  const { dailyReps, dailyGoal, streak, weeklyWorkouts } = useHomeDayData(userId);
  const goal = dailyGoal > 0 ? dailyGoal : null;
  const reps = dailyReps ?? null;
  const goalReached = goal !== null && reps !== null && reps >= goal;

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Deine Kennzahlen heute"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <Activity aria-hidden="true" className="size-4" />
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
        <div className="rounded-xl border border-border/70 bg-background/40 p-3">
          <dt className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Target aria-hidden="true" className="size-3" />
            Heute
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {reps === null ? "—" : goal !== null ? `${reps} / ${goal}` : `${reps}`}
            {goalReached && <span className="sr-only"> (Tagesziel erreicht)</span>}
          </dd>
        </div>
        <div className="rounded-xl border border-border/70 bg-background/40 p-3">
          <dt className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Flame aria-hidden="true" className="size-3" />
            Serie
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {streak > 0 ? `${streak} ${streak === 1 ? "Tag" : "Tage"}` : "—"}
          </dd>
        </div>
        <div className="rounded-xl border border-border/70 bg-background/40 p-3">
          <dt className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Activity aria-hidden="true" className="size-3" />
            Woche
          </dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">
            {weeklyWorkouts === null ? "—" : `${weeklyWorkouts}×`}
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-[11px] text-muted-foreground">
        {goalReached
          ? "Tagesziel erreicht — stark!"
          : goal === null
            ? "Kein Tagesziel gesetzt — du kannst eines im Training setzen."
            : "Echte Werte aus deinem Profil und deinen Trainingseinträgen."}
      </p>
    </section>
  );
}
