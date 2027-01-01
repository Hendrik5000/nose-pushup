export function nexusDayKey(value: string, timeZone?: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  if (!timeZone)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function nexusDayLabel(value: string, timeZone?: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Datum unbekannt";
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone }).format(date);
}

/** "Heute", "Gestern" and the weekday read faster than a date; older days keep the date. */
export function nexusDayName(
  value: string,
  { now = new Date(), short = false }: { now?: Date; short?: boolean } = {},
): string {
  const key = nexusDayKey(value);
  const date = new Date(value);
  if (!key) return nexusDayLabel(value);
  // Noon keeps the distance right when the clocks change.
  const noon = (day: Date) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12).getTime();
  const daysAgo = Math.round((noon(now) - noon(date)) / 86_400_000);
  if (daysAgo === 0) return "Heute";
  if (daysAgo === 1) return "Gestern";
  if (daysAgo > 1 && daysAgo < 7) return date.toLocaleDateString("de-DE", { weekday: "long" });
  return short
    ? date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" })
    : nexusDayLabel(value);
}
