// Alo 1.261: Wochen-Volumen — Liegestütz-Wiederholungen der letzten 8 Wochen
// aus ausschließlich echten, gespeicherten Trainingseinträgen (Supabase
// `workouts`, exercise_id "pushup"). Keine Schätzwerte, keine erfundenen
// Wochen: Wochen ohne Einträge bleiben ehrlich bei 0.

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  getWeeklyVolumeBuckets,
  type TrainingRecord,
  type TrainingWeekVolumeBucket,
} from "@/lib/training-dates";

const WEEKS_SHOWN = 8;
const CHART_WIDTH = 400;
const CHART_HEIGHT = 120;
const BAR_GAP = 10;

type LoadState = "loading" | "ready" | "unavailable";

function bucketBarTitle(bucket: TrainingWeekVolumeBucket): string {
  return `${bucket.label}: ${bucket.reps} Wiederholungen · ${bucket.sessions} ${
    bucket.sessions === 1 ? "Eintrag" : "Einträge"
  }`;
}

export function WeeklyVolumeCard({ userId }: { userId: string }) {
  const [state, setState] = useState<LoadState>("loading");
  const [buckets, setBuckets] = useState<TrainingWeekVolumeBucket[]>([]);

  useEffect(() => {
    let active = true;
    setState("loading");
    (async () => {
      const now = new Date();
      const horizon = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      horizon.setHours(0, 0, 0, 0);
      horizon.setDate(horizon.getDate() - (WEEKS_SHOWN - 1) * 7 - ((horizon.getDay() + 6) % 7));
      try {
        const { data, error } = await supabase
          .from("workouts")
          .select("count, created_at")
          .eq("user_id", userId)
          .eq("exercise_id", "pushup")
          .gte("created_at", horizon.toISOString());
        if (!active) return;
        if (error) {
          setState("unavailable");
          return;
        }
        const records = (data ?? []) as unknown as TrainingRecord[];
        setBuckets(getWeeklyVolumeBuckets(records, WEEKS_SHOWN, now));
        setState("ready");
      } catch {
        if (active) setState("unavailable");
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const maxReps = Math.max(0, ...buckets.map((bucket) => bucket.reps));
  const totalReps = buckets.reduce((sum, bucket) => sum + bucket.reps, 0);
  const hasAnyEntry = buckets.some((bucket) => bucket.sessions > 0);
  const average = buckets.length > 0 ? Math.round(totalReps / buckets.length) : 0;
  const runningWeek = buckets[buckets.length - 1];

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Wochen-Volumen der letzten acht Wochen"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <BarChart3 aria-hidden="true" className="size-4" />
          Wochen-Volumen
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          Letzte {WEEKS_SHOWN} Wochen
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Liegestütz-Wiederholungen aus gespeicherten Einträgen; die laufende Woche ist noch
        unvollständig.
      </p>

      {state === "loading" && (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Lade Verlauf…
        </p>
      )}
      {state === "unavailable" && (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Verlauf gerade nicht verfügbar — bitte später erneut versuchen.
        </p>
      )}
      {state === "ready" && !hasAnyEntry && (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Noch keine Einträge in den letzten {WEEKS_SHOWN} Wochen. Jedes gespeicherte Training
          erscheint hier als echte Woche.
        </p>
      )}

      {state === "ready" && hasAnyEntry && runningWeek && (
        <>
          <svg
            className="mt-4 w-full"
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            role="img"
            aria-label={`Wochen-Volumen: ${totalReps} Wiederholungen in ${WEEKS_SHOWN} Wochen, im Durchschnitt ${average} pro Woche.`}
          >
            <line
              x1="0"
              y1={CHART_HEIGHT - 1}
              x2={CHART_WIDTH}
              y2={CHART_HEIGHT - 1}
              className="stroke-border"
              strokeWidth="1"
            />
            {buckets.map((bucket, index) => {
              const barWidth = CHART_WIDTH / buckets.length - BAR_GAP;
              const x = index * (CHART_WIDTH / buckets.length) + BAR_GAP / 2;
              const height =
                bucket.reps > 0
                  ? Math.max(6, Math.round((bucket.reps / maxReps) * (CHART_HEIGHT - 8)))
                  : 2;
              return (
                <g key={bucket.startDay}>
                  <title>{bucketBarTitle(bucket)}</title>
                  <rect
                    x={x}
                    y={CHART_HEIGHT - height}
                    width={barWidth}
                    height={height}
                    rx="4"
                    className={index === buckets.length - 1 ? "fill-primary" : "fill-primary/45"}
                  />
                </g>
              );
            })}
          </svg>
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{buckets[0]?.label}</span>
            <span className="font-medium tabular-nums">
              Diese Woche: {runningWeek.reps} WH · {runningWeek.sessions}{" "}
              {runningWeek.sessions === 1 ? "Eintrag" : "Einträge"}
            </span>
            <span className="text-muted-foreground">{buckets[buckets.length - 1]?.label}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Ø {average} Wiederholungen pro Woche über alle {WEEKS_SHOWN} Wochen (Nullwochen zählen
            mit). Balken-Details per Maus- oder Touch-Hover.
          </p>
        </>
      )}
    </section>
  );
}
