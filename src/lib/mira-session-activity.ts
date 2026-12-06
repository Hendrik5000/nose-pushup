export type MiraSessionActivityRecord = Readonly<{ updatedAt: string }>;

export type MiraSessionActivityDay = Readonly<{
  date: Date;
  count: number;
}>;

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

/** Counts existing conversation records by their local calendar-day update date. */
export function summarizeMiraSessionActivity(
  sessions: readonly MiraSessionActivityRecord[],
  now: Date,
): MiraSessionActivityDay[] {
  const dates = Array.from(
    { length: 7 },
    (_, offset) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + offset),
  );
  const counts = new Map<string, number>(dates.map((date) => [localDayKey(date), 0]));

  for (const session of sessions) {
    const updatedAt = new Date(session.updatedAt);
    if (!Number.isFinite(updatedAt.getTime())) continue;

    const key = localDayKey(updatedAt);
    const count = counts.get(key);
    if (count !== undefined) counts.set(key, count + 1);
  }

  return dates.map((date) => ({ date, count: counts.get(localDayKey(date)) ?? 0 }));
}
