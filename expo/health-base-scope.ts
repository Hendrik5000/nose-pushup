export const BASE_HEALTH = [
  { id: "STEPS", key: "steps", label: "Schritte", limit: 200000 },
  { id: "ACTIVE_CALORIES_BURNED", key: "active_kcal", label: "Aktive kcal", limit: 20000 },
  { id: "SLEEP", key: "sleep_min", label: "Schlaf (min)", limit: 1440 },
] as const;
type BaseId = (typeof BASE_HEALTH)[number]["id"];
type BaseKey = (typeof BASE_HEALTH)[number]["key"];
type Preview = { day: string } & Partial<Record<BaseKey, number>>;
export const permission = (id: BaseId) => "android.permission.health.READ_" + id;

export function selectedBase(ids: unknown): BaseId[] | null {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > BASE_HEALTH.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => BASE_HEALTH.some((m) => m.id === id))
  )
    return null;
  return ids as BaseId[];
}

export async function readBaseHealth(args: {
  ids: unknown;
  day: string;
  current: () => boolean;
  permissions: (names: string[]) => Promise<Record<string, string>>;
  read: (ids: BaseId[]) => Promise<unknown>;
}): Promise<{
  status: "stale" | "denied" | "changedDay" | "failed" | "ready";
  preview: Preview | null;
  partial?: boolean;
}> {
  const ids = selectedBase(args.ids);
  const none = (status: "stale" | "denied" | "changedDay" | "failed") => ({
    status,
    preview: null,
  });
  if (!ids || !args.current()) return none("stale");
  try {
    const grants = await args.permissions(ids.map(permission));
    if (!args.current()) return none("stale");
    const approved = ids.filter((id) => grants[permission(id)] === "granted");
    if (!approved.length) return none("denied");
    const value = await args.read(approved);
    if (!args.current()) return none("stale");
    if (!value || typeof value !== "object" || Array.isArray(value)) return none("failed");
    const raw = value as Record<string, unknown>;
    if (raw.day !== args.day) return none("changedDay");
    const metrics = BASE_HEALTH.filter((m) => approved.includes(m.id));
    if (
      Object.keys(raw).some(
        (k) => k !== "day" && k !== "partial" && !metrics.some((m) => m.key === k),
      )
    )
      return none("failed");
    if ("partial" in raw && typeof raw.partial !== "boolean") return none("failed");
    const preview: Preview = { day: args.day };
    let count = 0;
    for (const m of metrics) {
      if (!(m.key in raw)) continue;
      const n = raw[m.key];
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0 || n > m.limit)
        return none("failed");
      preview[m.key] = n;
      count++;
    }
    return {
      status: "ready",
      preview: count ? preview : null,
      partial: approved.length !== ids.length || raw.partial === true || count < approved.length,
    };
  } catch {
    return none(args.current() ? "failed" : "stale");
  }
}
