// Alo 1.261: Wochen-Volumen — Liegestütz-Wiederholungen der letzten 8 Wochen
// aus ausschließlich echten, gespeicherten Trainingseinträgen (Supabase
// `workouts`, exercise_id "pushup"). Keine Schätzwerte, keine erfundenen
// Wochen: Wochen ohne Einträge bleiben ehrlich bei 0.

import { LoadPlace } from "@/components/alo/LoadProblem";
import { useEffect, useState, type CSSProperties } from "react";
import { Activity, BarChart3, Trophy } from "lucide-react";
import { AloStatsCard } from "@/components/alo/AloStatsCard";
import { supabase } from "@/integrations/supabase/client";
import {
  getWeeklyVolumeBuckets,
  type TrainingRecord,
  type TrainingWeekVolumeBucket,
} from "@/lib/training-dates";
import {
  getCompletedWeekComparison,
  getWeeklyVolumeChartMetrics,
  WEEKLY_VOLUME_CHART_GEOMETRY,
} from "@/lib/weekly-volume-chart";

const WEEKS_SHOWN = 8;
const {
  width: CHART_WIDTH,
  height: CHART_HEIGHT,
  left: CHART_LEFT,
  top: CHART_TOP,
  baseline: CHART_BASELINE,
  plotHeight: CHART_PLOT_HEIGHT,
} = WEEKLY_VOLUME_CHART_GEOMETRY;
const CHART_PLOT_WIDTH = CHART_WIDTH - CHART_LEFT - 4;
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

  const {
    maxReps,
    bestCompletedReps,
    totalReps,
    average,
    averageY,
    middleScaleReps,
    middleScaleY,
    runningWeekIndex,
  } = getWeeklyVolumeChartMetrics(buckets);
  const hasAnyEntry = buckets.some((bucket) => bucket.sessions > 0);
  const runningWeek = buckets[runningWeekIndex];
  const comparison = getCompletedWeekComparison(buckets);
  const comparisonMaxReps = Math.max(
    1,
    comparison?.earlier.reps ?? 0,
    comparison?.latest.reps ?? 0,
  );
  const comparisonDeltaLabel =
    comparison === null
      ? ""
      : comparison.delta === 0
        ? "Unverändert"
        : `${comparison.delta > 0 ? "+" : "−"}${Math.abs(comparison.delta)} Wdh. gegenüber davor`;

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
        Liegestütze · Echte Einträge · Nullwochen zählen im Durchschnitt mit.
      </p>

      {state === "loading" && (
        <LoadPlace shape="cards" count={1}>
          Lade Verlauf…
        </LoadPlace>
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
          <dl aria-label="Wochen-Kennzahlen" className="alo-stat-grid mt-4">
            <AloStatsCard
              title="Diese Woche"
              value={`${runningWeek.reps.toLocaleString("de-DE")} Wdh.`}
              detail={`${runningWeek.sessions} ${runningWeek.sessions === 1 ? "Eintrag" : "Einträge"}`}
              icon={BarChart3}
            />
            <AloStatsCard
              title="8-Wochen-Ø"
              value={`${average.toLocaleString("de-DE")} Wdh.`}
              detail="Pro Woche"
              icon={Activity}
            />
            <AloStatsCard
              title="Beste Woche"
              value={`${bestCompletedReps.toLocaleString("de-DE")} Wdh.`}
              detail="Bisher"
              icon={Trophy}
            />
          </dl>
          <div className="week-volume">
            <div>
              <svg
                className="w-full"
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                role="img"
                aria-label={`Wochen-Volumen: ${totalReps} Wiederholungen in ${WEEKS_SHOWN} Wochen, im Durchschnitt ${average} pro Woche. Die gestrichelte Linie zeigt diesen Durchschnitt. Hervorgehobene Balken markieren die stärksten abgeschlossenen Wochen; die laufende Woche ist vollfarbig. Die Skalenwerte links zeigen Wiederholungen.`}
              >
                {maxReps > 0 && (
                  <>
                    <line
                      x1={CHART_LEFT}
                      y1={CHART_TOP}
                      x2={CHART_WIDTH}
                      y2={CHART_TOP}
                      className="stroke-border/50"
                      strokeWidth="1"
                    />
                    <line
                      x1={CHART_LEFT}
                      y1={middleScaleY}
                      x2={CHART_WIDTH}
                      y2={middleScaleY}
                      className="stroke-border/50"
                      strokeWidth="1"
                    />
                    <text
                      x={CHART_LEFT - 6}
                      y={CHART_TOP + 3}
                      textAnchor="end"
                      className="fill-muted-foreground"
                      fontSize="18"
                      aria-hidden="true"
                    >
                      {maxReps}
                    </text>
                    {maxReps > 1 && (
                      <text
                        x={CHART_LEFT - 6}
                        y={middleScaleY + 3}
                        textAnchor="end"
                        className="fill-muted-foreground"
                        fontSize="18"
                        aria-hidden="true"
                      >
                        {middleScaleReps}
                      </text>
                    )}
                  </>
                )}
                <line
                  x1={CHART_LEFT}
                  y1={CHART_BASELINE}
                  x2={CHART_WIDTH}
                  y2={CHART_BASELINE}
                  className="stroke-border"
                  strokeWidth="1"
                />
                <text
                  x={CHART_LEFT - 6}
                  y={CHART_BASELINE + 3}
                  textAnchor="end"
                  className="fill-muted-foreground"
                  fontSize="18"
                  aria-hidden="true"
                >
                  0
                </text>
                {buckets.map((bucket, index) => {
                  const slotWidth = CHART_PLOT_WIDTH / buckets.length;
                  const barWidth = slotWidth - BAR_GAP;
                  const x = CHART_LEFT + index * slotWidth + BAR_GAP / 2;
                  const isRunningWeek = index === runningWeekIndex;
                  const isBestCompletedWeek =
                    !isRunningWeek && bestCompletedReps > 0 && bucket.reps === bestCompletedReps;
                  const height =
                    bucket.reps > 0
                      ? Math.max(6, Math.round((bucket.reps / maxReps) * CHART_PLOT_HEIGHT))
                      : 2;
                  return (
                    <g key={bucket.startDay}>
                      <title>
                        {bucketBarTitle(bucket)}
                        {isRunningWeek
                          ? " · laufende Woche"
                          : isBestCompletedWeek
                            ? " · stärkster abgeschlossener Wochenwert"
                            : ""}
                      </title>
                      <rect
                        x={x}
                        y={CHART_BASELINE - height}
                        width={barWidth}
                        height={height}
                        rx="4"
                        data-grow=""
                        data-week={isRunningWeek ? "now" : isBestCompletedWeek ? "best" : undefined}
                        style={{ "--order": index } as CSSProperties}
                        className={
                          isRunningWeek
                            ? "fill-primary"
                            : isBestCompletedWeek
                              ? "fill-chart-accent"
                              : "fill-primary/45"
                        }
                      />
                    </g>
                  );
                })}
                <line
                  x1={CHART_LEFT}
                  y1={averageY}
                  x2={CHART_WIDTH}
                  y2={averageY}
                  className="stroke-chart-accent"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              </svg>
              {/* A table never gets narrower than its words, so a box around it has to hide it. */}
              <div className="sr-only">
                <table>
                  <caption>
                    Wochenwerte: Wiederholungen und gespeicherte Einträge je Woche. Der Durchschnitt
                    von {average} Wiederholungen zählt Nullwochen mit.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Woche</th>
                      <th scope="col">Wiederholungen</th>
                      <th scope="col">Einträge</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buckets.map((bucket, index) => {
                      const isRunningWeek = index === runningWeekIndex;
                      const isBestCompletedWeek =
                        !isRunningWeek &&
                        bestCompletedReps > 0 &&
                        bucket.reps === bestCompletedReps;
                      return (
                        <tr key={bucket.startDay}>
                          <th scope="row">{bucket.label}</th>
                          <td>{bucket.reps}</td>
                          <td>{bucket.sessions}</td>
                          <td>
                            {isRunningWeek
                              ? "Laufende Woche"
                              : isBestCompletedWeek
                                ? "Stärkster abgeschlossener Wochenwert"
                                : "Abgeschlossene Woche"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{buckets[0]?.label}</span>
                <span className="text-muted-foreground">{buckets[buckets.length - 1]?.label}</span>
              </div>
            </div>
            <div>
              {comparison && (
                <div
                  data-compare=""
                  role="group"
                  aria-label={`Vergleich der letzten abgeschlossenen Wochen: ${comparison.earlier.label}, ${comparison.earlier.reps} Wiederholungen; ${comparison.latest.label}, ${comparison.latest.reps} Wiederholungen`}
                  className="rounded-2xl border border-chart-accent/25 bg-chart-accent/5 p-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs font-semibold">Letzte abgeschlossene Wochen</h3>
                    <span className="text-[11px] font-semibold tabular-nums text-foreground">
                      {comparisonDeltaLabel}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {[
                      { bucket: comparison.earlier, caption: "Davor", color: "bg-chart-accent" },
                      { bucket: comparison.latest, caption: "Zuletzt", color: "bg-primary" },
                    ].map(({ bucket, caption, color }) => (
                      <div
                        key={bucket.label}
                        className="grid grid-cols-[60px_minmax(0,1fr)_56px] items-center gap-2 text-[10px]"
                        title={bucket.label}
                      >
                        <span className="text-muted-foreground">{caption}</span>
                        <span aria-hidden="true" className="h-1.5 rounded-full bg-muted/70">
                          <span
                            data-fill
                            className={`block h-full rounded-full ${color}`}
                            style={{
                              width: `${Math.max(0, Math.min(100, (bucket.reps / comparisonMaxReps) * 100))}%`,
                            }}
                          />
                        </span>
                        <span className="text-right font-semibold tabular-nums">
                          {bucket.reps.toLocaleString("de-DE")} Wdh.
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div
                role="group"
                aria-label="Diagrammlegende"
                className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2 rounded-sm bg-primary" />
                  Laufende Woche
                </span>
                {bestCompletedReps > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 rounded-sm bg-chart-accent" />
                    Stärkster abgeschlossener Wochenwert
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-5 shrink-0 border-t-2 border-dashed border-chart-accent"
                  />
                  Ø {average} Wdh. pro Woche
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
