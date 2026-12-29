export type Activity = { user_id: string; day: string; sessions: number; total_reps: number };
export function periodRows<T extends { id: string }>(
  people: readonly T[],
  days: readonly Activity[],
  metric: "sessions" | "total_reps",
  from: string,
  to: string,
) {
  const totals = new Map<string, number>();
  const seen = new Set<string>();
  for (const day of days) {
    const key = day.user_id + "|" + day.day;
    if (
      day.day < from ||
      day.day > to ||
      seen.has(key) ||
      !Number.isSafeInteger(day[metric]) ||
      day[metric] < 0
    )
      continue;
    seen.add(key);
    totals.set(day.user_id, (totals.get(day.user_id) ?? 0) + day[metric]);
  }
  return people
    .filter((p) => totals.has(p.id))
    .map((person) => ({ person, value: totals.get(person.id)! }))
    .sort((a, b) => b.value - a.value);
}
export function anniversary(since: string | undefined, now = new Date()) {
  if (!since) return null;
  const date = new Date(since);
  if (!Number.isFinite(date.getTime()) || date > now) return null;
  const years = now.getFullYear() - date.getFullYear();
  return years > 0 && date.getDate() === now.getDate() && date.getMonth() === now.getMonth()
    ? years
    : null;
}
