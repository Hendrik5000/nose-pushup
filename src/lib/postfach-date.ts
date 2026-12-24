type DateGroup = "future" | "today" | "yesterday" | "older" | "unknown";

const GROUPS: { key: DateGroup; label: string }[] = [
  { key: "future", label: "Späteres Datum" },
  { key: "today", label: "Heute" },
  { key: "yesterday", label: "Gestern" },
  { key: "older", label: "Älter" },
  { key: "unknown", label: "Zeitpunkt unbekannt" },
];

function dayKey(date: Date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function postfachDateGroup(iso: string, now: Date): DateGroup {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "unknown";
  const day = dayKey(date);
  const today = dayKey(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day > today) return "future";
  if (day === today) return "today";
  if (day === dayKey(yesterday)) return "yesterday";
  return "older";
}

export function groupPostfachByDate<T extends { createdAt: string; id: string }>(
  items: readonly T[],
  now: Date,
) {
  const sorted = [...items].sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (!Number.isFinite(ta)) return Number.isFinite(tb) ? 1 : a.id.localeCompare(b.id);
    if (!Number.isFinite(tb)) return -1;
    return tb - ta || a.id.localeCompare(b.id);
  });
  const grouped = new Map<DateGroup, T[]>();
  for (const item of sorted) {
    const key = postfachDateGroup(item.createdAt, now);
    const entries = grouped.get(key) ?? [];
    entries.push(item);
    grouped.set(key, entries);
  }
  return GROUPS.flatMap((group) => {
    const entries = grouped.get(group.key);
    return entries?.length ? [{ ...group, entries }] : [];
  });
}

export function formatPostfachWhen(iso: string, now: Date) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  const time = date.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const detail = date.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const group = postfachDateGroup(iso, now);
  const label =
    group === "today"
      ? "Heute"
      : group === "yesterday"
        ? "Gestern"
        : date.toLocaleDateString("de-DE", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });
  return {
    display: `${label} · ${time}`,
    detail,
    dateTime: date.toISOString(),
  };
}

export function millisecondsUntilNextLocalDay(now: Date) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(100, next.getTime() - now.getTime() + 100);
}
