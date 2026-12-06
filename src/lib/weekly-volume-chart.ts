export const WEEKLY_VOLUME_CHART_GEOMETRY = {
  width: 400,
  height: 120,
  left: 60,
  top: 10,
  baseline: 112,
  plotHeight: 102,
} as const;

export type WeeklyVolumeChartMetrics = {
  maxReps: number;
  totalReps: number;
  average: number;
  bestCompletedReps: number;
  averageY: number;
  middleScaleReps: number;
  middleScaleY: number;
  runningWeekIndex: number;
};

export type CompletedWeekComparison = {
  earlier: { label: string; reps: number };
  latest: { label: string; reps: number };
  delta: number;
};

/** Compare the two latest completed buckets, excluding the final running week. */
export function getCompletedWeekComparison(
  buckets: readonly { label: string; reps: number }[],
): CompletedWeekComparison | null {
  if (buckets.length < 3) return null;

  const earlier = buckets[buckets.length - 3]!;
  const latest = buckets[buckets.length - 2]!;
  return { earlier, latest, delta: latest.reps - earlier.reps };
}

/** Derives chart metrics from real weekly buckets; the final bucket is the running week. */
export function getWeeklyVolumeChartMetrics(
  buckets: readonly { reps: number }[],
): WeeklyVolumeChartMetrics {
  const maxReps = Math.max(0, ...buckets.map((bucket) => bucket.reps));
  const totalReps = buckets.reduce((sum, bucket) => sum + bucket.reps, 0);
  const average = buckets.length > 0 ? Math.round(totalReps / buckets.length) : 0;
  const bestCompletedReps = Math.max(0, ...buckets.slice(0, -1).map((bucket) => bucket.reps));
  const averageY =
    maxReps > 0
      ? WEEKLY_VOLUME_CHART_GEOMETRY.baseline -
        (average / maxReps) * WEEKLY_VOLUME_CHART_GEOMETRY.plotHeight
      : WEEKLY_VOLUME_CHART_GEOMETRY.baseline;
  const middleScaleReps = maxReps > 1 ? Math.ceil(maxReps / 2) : 0;
  const middleScaleY =
    maxReps > 1
      ? WEEKLY_VOLUME_CHART_GEOMETRY.baseline -
        (middleScaleReps / maxReps) * WEEKLY_VOLUME_CHART_GEOMETRY.plotHeight
      : WEEKLY_VOLUME_CHART_GEOMETRY.baseline;

  return {
    maxReps,
    totalReps,
    average,
    bestCompletedReps,
    averageY,
    middleScaleReps,
    middleScaleY,
    runningWeekIndex: buckets.length - 1,
  };
}
