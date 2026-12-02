/**
 * Alo 1.214 + 1.230: Gewohnheits-/Supplement-Tracker (gerätelokal).
 * Jede Gewohnheit ist ein eigener Name; pro Tag max. ein Haken.
 * Kein Erfinden von Historie - Streaks zählen nur belegte Tage.
 */

import { dateKeyOffset } from "./sleep-log";

export type Habit = {
  id: string;
  name: string; // max. 60 Zeichen
  createdAt: string; // ISO
};

export type HabitStore = {
  habits: Habit[];
  checks: Record<string, string[]>; // habitId -> sortierte Liste "YYYY-MM-DD"
};

export const MAX_HABITS = 12;
export const MAX_HABIT_NAME = 60;

export function emptyHabitStore(): HabitStore {
  return { habits: [], checks: {} };
}

function isDateKey(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

export function normalizeHabitStore(raw: unknown): HabitStore {
  const store = emptyHabitStore();
  if (typeof raw !== "object" || raw === null) return store;
  const candidate = raw as Partial<HabitStore>;
  if (Array.isArray(candidate.habits)) {
    for (const h of candidate.habits) {
      if (
        typeof h === "object" &&
        h !== null &&
        typeof (h as Habit).id === "string" &&
        typeof (h as Habit).name === "string" &&
        (h as Habit).name.trim().length > 0
      ) {
        store.habits.push({
          id: (h as Habit).id,
          name: (h as Habit).name.slice(0, MAX_HABIT_NAME),
          createdAt: typeof (h as Habit).createdAt === "string" ? (h as Habit).createdAt : "",
        });
      }
    }
  }
  if (typeof candidate.checks === "object" && candidate.checks !== null) {
    const known = new Set(store.habits.map((h) => h.id));
    for (const [id, dates] of Object.entries(candidate.checks)) {
      if (!known.has(id) || !Array.isArray(dates)) continue;
      store.checks[id] = Array.from(new Set(dates.filter(isDateKey))).sort();
    }
  }
  return store;
}

export function addHabit(
  store: HabitStore,
  name: string,
  now: Date = new Date(),
): HabitStore | string {
  const trimmed = name.trim().slice(0, MAX_HABIT_NAME);
  if (trimmed.length === 0) return "Name fehlt";
  if (store.habits.length >= MAX_HABITS) return `Maximal ${MAX_HABITS} Gewohnheiten`;
  if (store.habits.some((h) => h.name.toLowerCase() === trimmed.toLowerCase())) {
    return "Gewohnheit existiert bereits";
  }
  return {
    ...store,
    habits: [
      ...store.habits,
      { id: `h${now.getTime().toString(36)}`, name: trimmed, createdAt: now.toISOString() },
    ],
    checks: { ...store.checks },
  };
}

export function removeHabit(store: HabitStore, id: string): HabitStore {
  const checks = { ...store.checks };
  delete checks[id];
  return { habits: store.habits.filter((h) => h.id !== id), checks };
}

export function toggleHabitDay(
  store: HabitStore,
  id: string,
  dateKey: string,
  now: Date = new Date(),
): HabitStore {
  const dates = new Set(store.checks[id] ?? []);
  if (dates.has(dateKey)) dates.delete(dateKey);
  else dates.add(isDateKey(dateKey) ? dateKey : dateKeyOffset(0, now));
  return {
    ...store,
    checks: { ...store.checks, [id]: Array.from(dates).sort() },
  };
}

/** Streak: aufeinanderfolgende belegte Tage rückwärts ab heute (oder gestern). */
export function habitStreak(dates: readonly string[], now: Date = new Date()): number {
  const set = new Set(dates);
  let streak = 0;
  let offset = 0;
  if (!set.has(dateKeyOffset(0, now))) offset = 1;
  while (set.has(dateKeyOffset(offset + streak, now))) streak += 1;
  return streak;
}

export function formatHabitLine(habit: Habit, store: HabitStore, now: Date = new Date()): string {
  const dates = store.checks[habit.id] ?? [];
  const streak = habitStreak(dates, now);
  const doneToday = dates.includes(dateKeyOffset(0, now));
  return `${habit.name}: ${doneToday ? "heute erledigt" : "heute offen"} · Streak ${streak}`;
}

/** Letzte n Wochen als Hitze-Map: count pro Tag (0/1). */
export function habitHeatmap(
  dates: readonly string[],
  weeks: number,
  now: Date = new Date(),
): { dateKey: string; done: boolean }[] {
  const set = new Set(dates);
  const out: { dateKey: string; done: boolean }[] = [];
  for (let i = weeks * 7 - 1; i >= 0; i -= 1) {
    const key = dateKeyOffset(i, now);
    out.push({ dateKey: key, done: set.has(key) });
  }
  return out;
}
