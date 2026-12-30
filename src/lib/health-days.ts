import { SLEEP_GOAL_HOURS } from "@/lib/sleep-log";
import { formatDecimal, formatPlain } from "@/lib/format-number";

export type HealthDayEntry = {
  day: string;
  steps: number;
  active_kcal: number;
  weight_kg: number | null;
  sleep_min: number;
  source: string;
};

export type HealthMeasure = "steps" | "sleep" | "energy";

/** What a day can show. Zero is what the table holds where nothing was measured. */
export const HEALTH_MEASURES: Record<
  HealthMeasure,
  {
    label: string;
    of: (entry: HealthDayEntry) => number;
    text: (value: number) => string;
    unit: string;
  }
> = {
  steps: {
    label: "Schritte",
    of: (entry) => entry.steps,
    text: (value) => Math.round(value).toLocaleString("de-DE"),
    unit: "Schritte",
  },
  sleep: {
    label: "Schlaf",
    of: (entry) => entry.sleep_min / 60,
    text: (value) => formatDecimal(value),
    unit: "h Schlaf",
  },
  energy: {
    label: "Energie",
    of: (entry) => entry.active_kcal,
    text: (value) => Math.round(value).toLocaleString("de-DE"),
    unit: "aktive kcal",
  },
};

/** The goal a measure has, or null: nobody set one for energy. */
export const healthGoal = (measure: HealthMeasure, stepsGoal: number) =>
  measure === "steps" ? stepsGoal : measure === "sleep" ? SLEEP_GOAL_HOURS : null;

const shift = (day: string, by: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
};

/** Seven days in a row, `back` weeks before the one that ends today. Days without an entry stay. */
export function healthWeek(entries: HealthDayEntry[], today: string, back: number) {
  const known = new Map(entries.map((entry) => [entry.day, entry]));
  return Array.from({ length: 7 }, (_, index) => {
    const day = shift(today, index - 6 - back * 7);
    return { day, entry: known.get(day) ?? null };
  });
}

/** How many weeks one can go back until the oldest entry. */
export function healthWeeksBack(entries: HealthDayEntry[], today: string) {
  const oldest = entries.reduce((first, { day }) => (day < first ? day : first), today);
  const days = (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${oldest}T12:00:00Z`)) / 86_400_000;
  return Math.floor(days / 7);
}

/** Everything a day holds in one line, never a zero for something nobody measured. */
export function healthDayText(entry: HealthDayEntry, without?: HealthMeasure) {
  const parts = (Object.keys(HEALTH_MEASURES) as HealthMeasure[])
    .filter((id) => id !== without && HEALTH_MEASURES[id].of(entry) > 0)
    .map((id) => {
      const { of, text, unit } = HEALTH_MEASURES[id];
      return `${text(of(entry))} ${unit}`;
    });
  if (entry.weight_kg != null) parts.push(`${formatPlain(entry.weight_kg)} kg`);
  return parts.join(" · ");
}

/** Where a day came from, if it was not written down by hand. */
export const healthSource = (source: string | null) =>
  source === "health_connect" ? "Health Connect" : source?.startsWith("watch") ? "Uhr" : null;
