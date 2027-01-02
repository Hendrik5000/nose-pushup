export type SleepLogEntry = {
  date: string; // YYYY-MM-DD
  hours: number | null; // 0-24, Viertelstunden-Raster; null = Dauer nicht eingetragen
  quality: 1 | 2 | 3 | 4 | 5 | null;
};

export type LogStore = Record<string, SleepLogEntry>;

export function dateKeyOffset(offsetDays: number, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function recordedSleepHours(entry: SleepLogEntry | null | undefined): number | null {
  const hours = entry?.hours;
  return typeof hours === "number" && Number.isFinite(hours) && hours >= 0 && hours <= 24
    ? hours
    : null;
}

export function buildSleepWeek(store: LogStore, now: Date = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = dateKeyOffset(6 - index, now);
    const localDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
    return {
      date,
      label: localDate.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", ""),
      fullLabel: localDate.toLocaleDateString("de-DE", {
        day: "numeric",
        month: "long",
        weekday: "long",
      }),
      hours: recordedSleepHours(store[date]),
    };
  });
}

export function sleepChartScale(days: readonly { hours: number | null }[]) {
  // Neutral scale based on observed values, no health target or prediction.
  const values = days.flatMap(({ hours }) => (hours === null ? [] : [hours]));
  return Math.max(8, Math.ceil(Math.max(0, ...values) / 4) * 4);
}

export function sleepDebtHours(sleepMinLast7: number[]): number {
  if (!sleepMinLast7.length) return 0;
  const target = 8 * 60;
  const debt = sleepMinLast7.reduce((acc, m) => acc + Math.max(0, target - m), 0);
  return Math.round((debt / 60) * 10) / 10;
}
