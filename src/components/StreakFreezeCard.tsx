import { Link } from "@tanstack/react-router";
import { Flame, Snowflake } from "lucide-react";
import type { LiveStreak } from "@/lib/training-streak";

function status({ days, trainedToday, bridged, freezes }: LiveStreak): string {
  if (days === 0) return "Gerade läuft keine Serie. Dein nächstes Training startet eine neue.";
  if (trainedToday) return "Heute ist erledigt – deine Serie steht.";
  if (bridged) return "Gestern fehlt. Trainierst du heute, hält ein Schutz deine Serie.";
  return freezes > 0
    ? "Trainiere heute, damit deine Serie weiterläuft. Einen verpassten Tag fängt ein Schutz ab."
    : "Trainiere heute, sonst beginnt deine Serie von vorn.";
}

/**
 * The database uses a protection by itself when the next workout is saved, so there is nothing to
 * switch on here: the card only tells what is stored in the account.
 */
export function StreakFreezeCard({ streak }: { streak: LiveStreak }) {
  const Icon = streak.bridged ? Snowflake : Flame;
  return (
    <section className="mt-4 rounded-3xl border border-border bg-card/60 p-4 backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Serien-Schutz</h2>
          <p className="mt-1 text-xs text-muted-foreground">{status(streak)}</p>
        </div>
        <Icon className="size-6 shrink-0 text-primary" aria-hidden="true" />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-background/50 p-3">
          <dt className="text-muted-foreground">Serie</dt>
          <dd className="mt-1 text-lg font-bold tabular-nums">
            {streak.days} {streak.days === 1 ? "Tag" : "Tage"}
          </dd>
        </div>
        <div className="rounded-xl bg-background/50 p-3">
          <dt className="text-muted-foreground">Schutz übrig</dt>
          <dd className="mt-1 text-lg font-bold tabular-nums">{streak.freezes}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Ein Schutz springt von selbst ein, wenn genau ein Tag fehlt – höchstens einmal pro Woche.
      </p>
      <Link
        to="/season"
        hash="social-rewards"
        className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-primary underline-offset-4 hover:underline"
      >
        Schutz im Belohnungs-Shop holen
      </Link>
    </section>
  );
}
