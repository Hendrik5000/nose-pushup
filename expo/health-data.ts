/** A number the way it is written in German, with a fixed count of decimals: 6,3 or 1.234,50. */
export function formatDecimal(value: number, decimals = 1): string {
  return value.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Only as many decimals as the number has: 60 or 62,5. */
export const formatPlain = (value: number, decimals = 2) =>
  value.toLocaleString("de-DE", { maximumFractionDigits: decimals });
export type ExistingHealthMetrics = {
  steps: number | null;
  active_kcal: number | null;
  weight_kg: number | null;
  sleep_min: number | null;
};

export type HealthMetricsDraft = {
  steps: string;
  kcal: string;
  weight: string;
  sleepHours: string;
};

export type MergedHealthMetrics = {
  steps: number;
  active_kcal: number;
  weight_kg: number | null;
  sleep_min: number;
};

export class HealthEntryInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HealthEntryInputError";
  }
}

function readDraftNumber(raw: string, label: string, integer = false): number | null {
  if (!raw.trim()) return null;

  const value = Number(raw);
  if (!Number.isFinite(value) || (integer && !Number.isInteger(value))) {
    const expected = integer ? "eine ganze Zahl" : "eine gültige Zahl";
    throw new HealthEntryInputError(`${label}: Bitte ${expected} eingeben.`);
  }
  return value;
}

/** Blank fields preserve the stored metric; only explicitly entered values replace it. */
export function mergeHealthEntryMetrics(
  existing: ExistingHealthMetrics | null,
  draft: HealthMetricsDraft,
): MergedHealthMetrics {
  const steps = readDraftNumber(draft.steps, "Schritte", true);
  const kcal = readDraftNumber(draft.kcal, "Aktive Kalorien", true);
  const weight = readDraftNumber(draft.weight, "Gewicht");
  const sleepHours = readDraftNumber(draft.sleepHours, "Schlafdauer");

  return {
    steps: steps === null ? (existing?.steps ?? 0) : Math.max(0, Math.min(200_000, steps)),
    active_kcal: kcal === null ? (existing?.active_kcal ?? 0) : Math.max(0, Math.min(20_000, kcal)),
    weight_kg:
      weight === null ? (existing?.weight_kg ?? null) : Math.max(20, Math.min(400, weight)),
    sleep_min:
      sleepHours === null
        ? (existing?.sleep_min ?? 0)
        : Math.max(0, Math.min(1_440, Math.round(sleepHours * 60))),
  };
}
export function measuredHealthValue(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

export function averageMeasuredHealthValue(values: Array<number | null | undefined>): {
  average: number | null;
  count: number;
} {
  const measured = values.filter((value): value is number => measuredHealthValue(value) !== null);
  if (measured.length === 0) return { average: null, count: 0 };

  return {
    average: measured.reduce((sum, value) => sum + value, 0) / measured.length,
    count: measured.length,
  };
}
export const SLEEP_GOAL_HOURS = 8;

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

export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
type HealthDatabase = import("@supabase/supabase-js").SupabaseClient;

// The client handles defaultToNull for sparse upserts; keep the existing option.
const sparseUpsertOptions = { onConflict: "user_id,day", defaultToNull: false };

export function normalizedDay(value: string) {
  const key = value.trim().replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, "$3-$2-$1");
  const date = new Date(key + "T12:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(key) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== key
  )
    throw new HealthEntryInputError("Bitte ein gültiges Datum als TT.MM.JJJJ eingeben.");
  return key;
}
export function healthPatch(draft: HealthMetricsDraft) {
  const clean = { ...draft };
  const limits = { steps: [0, 200000], kcal: [0, 20000], sleepHours: [0, 24], weight: [20, 400] };
  const keys = Object.keys(limits) as (keyof HealthMetricsDraft)[];
  for (const key of keys) {
    const value = (clean[key] = draft[key].trim().replace(",", "."));
    if (!value) continue;
    const [min, max] = limits[key];
    if (!/^\d+(\.\d+)?$/.test(value) || Number(value) < min || Number(value) > max)
      throw new HealthEntryInputError(
        "Bitte prüfe deine Eingaben. Erlaubt sind 0 bis 200.000 Schritte, 0 bis 20.000 kcal, 0 bis 24 Stunden und 20 bis 400 kg.",
      );
  }
  if (!keys.some((key) => clean[key]))
    throw new HealthEntryInputError("Bitte mindestens einen Wert eingeben.");
  const merged = mergeHealthEntryMetrics(null, clean);
  // Omit blank fields from the conflict update to preserve simultaneous device measurements.
  return {
    ...(clean.steps && { steps: merged.steps }),
    ...(clean.kcal && { active_kcal: merged.active_kcal }),
    ...(clean.sleepHours && { sleep_min: merged.sleep_min }),
    ...(clean.weight && { weight_kg: merged.weight_kg }),
  };
}
export async function saveHealth(
  db: HealthDatabase,
  uid: string,
  date: string,
  draft: HealthMetricsDraft,
) {
  const day = normalizedDay(date),
    patch = healthPatch(draft);
  const session = await db.auth.getSession();
  if (session.error || session.data.session?.user.id !== uid) throw new Error();
  const result = await db
    .from("health_entries")
    .upsert({ user_id: uid, day, source: "manual", ...patch }, sparseUpsertOptions)
    .select("day,steps,active_kcal,weight_kg,sleep_min,source")
    .single();
  if (result.error || result.data?.day !== day) throw new Error();
  let profileSaved = true;
  if (patch.weight_kg != null) {
    try {
      const update = await db
        .from("profiles")
        .update({ weight_kg: result.data.weight_kg })
        .eq("id", uid)
        .select("id")
        .single();
      profileSaved = !update.error && update.data?.id === uid;
    } catch {
      profileSaved = false;
    }
  }
  return { entry: result.data, profileSaved };
}
export async function loadHealth(db: HealthDatabase, uid: string, active: () => boolean) {
  const all: HealthDayEntry[] = [];
  for (let start = 0; active(); start += 500) {
    const { data, error } = await db
      .from("health_entries")
      .select("day,steps,active_kcal,weight_kg,sleep_min,source")
      .eq("user_id", uid)
      .order("day", { ascending: false })
      .range(start, start + 499);
    if (error || !Array.isArray(data)) throw new Error();
    all.push(...data);
    if (data.length < 500) break;
  }
  return all;
}
const limits = { steps: 200000, active_kcal: 20000, sleep_min: 1440 };
export function importPatch(preview: Record<string, unknown>, selected: string[], today: string) {
  if (preview.day !== today)
    throw new HealthEntryInputError("Bitte lade die heutigen Werte erneut.");
  const patch: Record<string, number> = {};
  for (const [key, max] of Object.entries(limits)) {
    if (!selected.includes(key)) continue;
    const value = preview[key];
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max)
      throw new HealthEntryInputError("Messwert außerhalb des gültigen Bereichs.");
    patch[key] = value;
  }
  if (!Object.keys(patch).length) throw new HealthEntryInputError("Wähle mindestens einen Wert.");
  return patch;
}
export async function saveImport(
  db: HealthDatabase,
  uid: string,
  preview: Record<string, unknown>,
  selected: string[],
  current: () => boolean = () => true,
) {
  if (!current()) throw new Error();
  const patch = importPatch(preview, selected, localDay());
  const auth = await db.auth.getSession();
  if (!current() || auth.error || auth.data.session?.user.id !== uid || preview.day !== localDay())
    throw new Error();
  const result = await db
    .from("health_entries")
    .upsert(
      { user_id: uid, day: preview.day, source: "health_connect", ...patch },
      sparseUpsertOptions,
    )
    .select("day,steps,active_kcal,weight_kg,sleep_min,source")
    .single();
  if (!current() || result.error || result.data?.day !== preview.day) throw new Error();
  return result.data;
}
