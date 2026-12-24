/**
 * Alo 1.212 + 1.213: Manuelles Schlaf-Log (gerätelokal) und ehrlicher
 * Wochenrückblick über Wasser, Stimmung und Schlaf.
 * Bewusst lokal: keine Cloud-Synchronisation, keine Schätzwerte.
 */

export const SLEEP_GOAL_HOURS = 8;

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

export function clampHours(value: unknown): number | null {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim()))
    return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(24, Math.round(n * 4) / 4));
}

export function clampQuality(value: unknown): 1 | 2 | 3 | 4 | 5 | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5) return null;
  return value as 1 | 2 | 3 | 4 | 5;
}

export function setSleepLogEntry(
  store: LogStore,
  date: string,
  hours: number | null,
  quality: 1 | 2 | 3 | 4 | 5 | null,
): LogStore {
  const next: LogStore = { ...store };
  const existing = next[date];
  const nextHours = hours === null ? null : clampHours(hours);
  const nextQuality = quality === null ? null : clampQuality(quality);
  if (nextHours === null && nextQuality === null) {
    delete next[date];
    return next;
  }
  next[date] = {
    date,
    hours: nextHours ?? existing?.hours ?? null,
    quality: nextQuality ?? existing?.quality ?? null,
  };
  return next;
}

/** Missing duration is distinct from a deliberately recorded 0 h. */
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

/** Explicitly remove the quality rating without deleting a recorded duration. */
export function clearSleepQuality(store: LogStore, date: string): LogStore {
  const entry = store[date];
  if (!entry) return store;
  const next = { ...store };
  const hours = recordedSleepHours(entry);
  if (hours === null) delete next[date];
  else next[date] = { date, hours, quality: null };
  return next;
}

export const QUALITY_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Schlecht",
  2: "Unruhig",
  3: "Okay",
  4: "Gut",
  5: "Erholsam",
};

export function formatSleepEntryLine(entry: SleepLogEntry | null): string | null {
  if (!entry) return null;
  const hours = recordedSleepHours(entry);
  const quality = clampQuality(entry.quality);
  if (hours === null) return quality ? `Schlafqualität: ${QUALITY_LABELS[quality]}` : null;
  const diff = Math.round((hours - SLEEP_GOAL_HOURS) * 4) / 4;
  const diffText =
    diff === 0
      ? "genau am Ziel"
      : diff > 0
        ? `${diff} h über Ziel`
        : `${Math.abs(diff)} h unter Ziel`;
  const qualityText = quality ? ` · ${QUALITY_LABELS[quality]}` : "";
  return `${hours} h · ${diffText}${qualityText}`;
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

export type WeeklyReview = {
  sleepDays: number;
  sleepAverage: number | null;
  waterTotalMl: number;
  moodDays: number;
  moodAverage: number | null;
  missingDays: number;
};

/**
 * Wochenrückblick: liest die ECHTEN lokalen Quellen (Schlaf-Log, Wasser aus
 * extra-features, Stimmung aus extra-features). Fehlende Tage bleiben fehlend.
 */
export function buildWeeklyReview(
  sleepStore: LogStore,
  waterByDay: Record<string, number>,
  moodByDay: Record<string, number | null>,
  now: Date = new Date(),
): WeeklyReview {
  const sleep: number[] = [];
  const moods: number[] = [];
  let waterTotalMl = 0;
  let days = 0;
  for (let i = 0; i < 7; i += 1) {
    const key = dateKeyOffset(i, now);
    const s = sleepStore[key];
    const hours = recordedSleepHours(s);
    if (hours !== null) sleep.push(hours);
    waterTotalMl += waterByDay[key] ?? 0;
    const mood = moodByDay[key];
    if (typeof mood === "number") moods.push(mood);
    if (
      hours !== null ||
      clampQuality(s?.quality) !== null ||
      (waterByDay[key] ?? 0) > 0 ||
      typeof mood === "number"
    )
      days += 1;
  }
  return {
    sleepDays: sleep.length,
    sleepAverage: avg(sleep),
    waterTotalMl,
    moodDays: moods.length,
    moodAverage: avg(moods),
    missingDays: 7 - days,
  };
}

export function formatWeeklyReviewLines(review: WeeklyReview): string[] {
  if (review.missingDays === 7) return ["Noch keine Einträge in den letzten 7 Tagen."];
  const lines: string[] = [];
  lines.push(
    review.sleepAverage !== null
      ? `Schlaf: im Schnitt ${review.sleepAverage} h (Ziel ${SLEEP_GOAL_HOURS} h).`
      : "Schlaf: keine Angaben zur Dauer.",
  );
  lines.push(
    review.waterTotalMl > 0
      ? `Wasser: ${(review.waterTotalMl / 1000).toFixed(1).replace(".", ",")} l gesamt.`
      : "Wasser: keine Einträge.",
  );
  lines.push(
    review.moodAverage !== null
      ? `Stimmung: im Schnitt ${review.moodAverage} / 5.`
      : "Stimmung: keine Einträge.",
  );
  if (review.missingDays > 0) {
    lines.push(`${review.missingDays} Tage ohne Eintrag — es wird nichts geschätzt.`);
  }
  return lines;
}
