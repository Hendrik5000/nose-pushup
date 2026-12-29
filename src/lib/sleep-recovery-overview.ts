import { buildSleepWeek, clampQuality, type LogStore } from "./sleep-log";

export function buildSleepRecoveryOverview(store: LogStore, now = new Date()) {
  const days = buildSleepWeek(store, now).map((day) => ({
    ...day,
    quality: clampQuality(store[day.date]?.quality),
  }));
  const durations = days.flatMap(({ hours }) => (hours === null ? [] : [hours]));
  const ratings = days.flatMap(({ quality }) => (quality === null ? [] : [quality]));
  const average = (values: number[]) =>
    values.length
      ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
      : null;
  return {
    days,
    durationCount: durations.length,
    qualityCount: ratings.length,
    averageHours: average(durations),
    averageQuality: average(ratings),
    today: days[days.length - 1],
  };
}
