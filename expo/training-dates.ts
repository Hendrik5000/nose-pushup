export type TrainingRecord = {
  count: number | null;
  created_at: string | null;
};

export type TrainingWeekBounds = {
  /** Local calendar dates, formatted YYYY-MM-DD. */
  startDay: string;
  endDayExclusive: string;
  /** ISO timestamps for querying timestamptz values at local midnight. */
  startInclusive: string;
  endExclusive: string;
};

/** A calendar date key in the computer's current local timezone. */
export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Returns the Monday 00:00 local-time boundary and the following Monday. */
export function getTrainingWeekBounds(now = new Date()): TrainingWeekBounds {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setHours(0, 0, 0, 0);
  const daysSinceMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - daysSinceMonday);

  const nextMonday = new Date(monday);
  nextMonday.setDate(nextMonday.getDate() + 7);

  return {
    startDay: localDateKey(monday),
    endDayExclusive: localDateKey(nextMonday),
    startInclusive: monday.toISOString(),
    endExclusive: nextMonday.toISOString(),
  };
}

/** Local midnight to the next local midnight (23 or 25 hours when the clocks change). */
export function getTrainingDayBounds(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { startInclusive: start.toISOString(), endExclusive: end.toISOString() };
}

/** Sums the reps saved on the local calendar day of `now`. */
export function countTrainingDayReps(records: readonly TrainingRecord[], now = new Date()): number {
  const today = localDateKey(now);
  return records.reduce((total, { count, created_at }) => {
    if (!created_at || localDateKey(new Date(created_at)) !== today) return total;
    return typeof count === "number" && Number.isFinite(count) && count > 0 ? total + count : total;
  }, 0);
}

/** Sums real workout reps by the saved created_at timestamp, not by streak or best. */
export function sumTrainingWeekReps(records: readonly TrainingRecord[], now = new Date()): number {
  const { startInclusive, endExclusive } = getTrainingWeekBounds(now);
  const start = Date.parse(startInclusive);
  const end = Date.parse(endExclusive);

  return records.reduce((total, record) => {
    const createdAt = record.created_at ? Date.parse(record.created_at) : Number.NaN;
    const count = record.count;
    if (!Number.isFinite(createdAt) || createdAt < start || createdAt >= end) return total;
    if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return total;
    return total + count;
  }, 0);
}

/** Counts saved workout records in the current local Monday-to-Monday week. */
export function countTrainingWeekSessions(
  records: readonly TrainingRecord[],
  now = new Date(),
): number {
  const { startInclusive, endExclusive } = getTrainingWeekBounds(now);
  const start = Date.parse(startInclusive);
  const end = Date.parse(endExclusive);

  return records.reduce((total, record) => {
    const createdAt = record.created_at ? Date.parse(record.created_at) : Number.NaN;
    return Number.isFinite(createdAt) && createdAt >= start && createdAt < end ? total + 1 : total;
  }, 0);
}

export type TrainingWeekVolumeBucket = {
  /** Local calendar dates, formatted YYYY-MM-DD. */
  startDay: string;
  endDayExclusive: string;
  /** Human label of the week range, e.g. "08.01.–14.01.". */
  label: string;
  reps: number;
  sessions: number;
};

/**
 * Alo 1.261: Bins real workout records into the last `weeks` local
 * Monday-to-Monday windows (oldest first, last bucket is the running week).
 * Only finite, non-negative counts are counted — same rule as
 * sumTrainingWeekReps. Zero weeks stay in the chart as honest zero weeks.
 */
export function getWeeklyVolumeBuckets(
  records: readonly TrainingRecord[],
  weeks = 8,
  now = new Date(),
): TrainingWeekVolumeBucket[] {
  const safeWeeks = Math.max(1, Math.floor(weeks));
  const current = getTrainingWeekBounds(now);
  const firstStart = new Date(current.startInclusive);
  firstStart.setDate(firstStart.getDate() - (safeWeeks - 1) * 7);

  const parsed = records
    .map((record) => ({
      at: record.created_at ? Date.parse(record.created_at) : Number.NaN,
      count:
        typeof record.count === "number" && Number.isFinite(record.count) && record.count >= 0
          ? record.count
          : 0,
    }))
    .filter((entry) => Number.isFinite(entry.at));

  const formatDay = (date: Date) =>
    `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.`;

  const buckets: TrainingWeekVolumeBucket[] = [];
  for (let index = 0; index < safeWeeks; index++) {
    const start = new Date(firstStart);
    start.setDate(start.getDate() + index * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const startMs = start.getTime();
    const endMs = end.getTime();

    let reps = 0;
    let sessions = 0;
    for (const entry of parsed) {
      if (entry.at >= startMs && entry.at < endMs) {
        reps += entry.count;
        sessions += 1;
      }
    }

    buckets.push({
      startDay: localDateKey(start),
      endDayExclusive: localDateKey(end),
      label: `${formatDay(start)}–${formatDay(new Date(endMs - 1))}`,
      reps,
      sessions,
    });
  }
  return buckets;
}
