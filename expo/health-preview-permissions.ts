const READ_METRICS = [
  "STEPS",
  "ACTIVE_CALORIES_BURNED",
  "SLEEP",
  "HEART_RATE",
  "DISTANCE",
  "EXERCISE",
  "WEIGHT",
] as const;

/** Recheck existing OS grants without requesting new permissions or reading a metric. */
export async function healthPreviewPermissionState(
  ids: unknown,
  current: () => boolean,
  check: (permission: string) => Promise<boolean>,
): Promise<"granted" | "denied" | "stale"> {
  if (!current()) return "stale";
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > READ_METRICS.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => READ_METRICS.some((known) => known === id))
  )
    return "denied";
  try {
    for (const id of ids) {
      if (!current()) return "stale";
      const granted = await check("android.permission.health.READ_" + id);
      if (!current()) return "stale";
      if (granted !== true) return "denied";
    }
    return "granted";
  } catch {
    return current() ? "denied" : "stale";
  }
}
