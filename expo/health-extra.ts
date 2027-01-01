export const EXTRA_HEALTH = [
  { id: "HEART_RATE", key: "heart_bpm", label: "Durchschnittlicher Puls", unit: "bpm", divisor: 1 },
  { id: "DISTANCE", key: "distance_m", label: "Distanz heute", unit: "km", divisor: 1000 },
  { id: "EXERCISE", key: "exercise_min", label: "Trainingsdauer heute", unit: "min", divisor: 1 },
  {
    id: "WEIGHT",
    key: "weight_g",
    label: "Durchschnittliches Gewicht heute",
    unit: "kg",
    divisor: 1000,
  },
] as const;
type ExtraId = (typeof EXTRA_HEALTH)[number]["id"];
export type ExtraRow = { id: ExtraId; label: string; value: number; unit: string };
export function selectedExtra(ids: unknown): ExtraId[] | null {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > EXTRA_HEALTH.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => EXTRA_HEALTH.some((m) => m.id === id))
  )
    return null;
  return ids as ExtraId[];
}
export function normalizeExtra(data: unknown, chosen: ExtraId[], day: string) {
  if (!data || typeof data !== "object" || (data as Record<string, unknown>).day !== day)
    return null;
  const raw = data as Record<string, unknown>;
  return EXTRA_HEALTH.filter((m) => chosen.includes(m.id)).flatMap((m): ExtraRow[] => {
    const n = raw[m.key];
    if (
      typeof n !== "number" ||
      !Number.isSafeInteger(n) ||
      n < 0 ||
      n > 2147483647 ||
      ((m.id === "HEART_RATE" || m.id === "WEIGHT") && n === 0)
    )
      return [];
    return [{ id: m.id, label: m.label, value: n / m.divisor, unit: m.unit }];
  });
}
export async function readExtraHealth(args: {
  ids: unknown;
  day: string;
  current: () => boolean;
  permissions: (names: string[]) => Promise<Record<string, string>>;
  read: (ids: ExtraId[]) => Promise<unknown>;
}) {
  const ids = selectedExtra(args.ids);
  if (!ids || !args.current()) return { status: "stale" as const, rows: [] };
  const permission = (id: string) => "android.permission.health.READ_" + id;
  try {
    const granted = await args.permissions(ids.map(permission));
    if (!args.current()) return { status: "stale" as const, rows: [] };
    const approved = ids.filter((id) => granted[permission(id)] === "granted");
    if (!approved.length) return { status: "denied" as const, rows: [] };
    const value = await args.read(approved);
    if (!args.current()) return { status: "stale" as const, rows: [] };
    const rows = normalizeExtra(value, approved, args.day);
    if (!rows) return { status: "changedDay" as const, rows: [] };
    return {
      status: "ready" as const,
      rows,
      partial:
        approved.length !== ids.length ||
        (value as Record<string, unknown>).partial === true ||
        rows.length !== approved.length,
    };
  } catch {
    return { status: args.current() ? ("failed" as const) : ("stale" as const), rows: [] };
  }
}
