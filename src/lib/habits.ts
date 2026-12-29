/**
 * Alo 1.214 + 1.230: Gewohnheits-/Supplement-Tracker (gerätelokal).
 * Jede Gewohnheit ist ein eigener Name; pro Tag max. ein Haken.
 * Kein Erfinden von Historie - Streaks zählen nur belegte Tage.
 */

import { dateKeyOffset } from "./sleep-log";

export const HABIT_WEEKDAYS = [
  { id: 1, label: "Mo", full: "Montag" },
  { id: 2, label: "Di", full: "Dienstag" },
  { id: 3, label: "Mi", full: "Mittwoch" },
  { id: 4, label: "Do", full: "Donnerstag" },
  { id: 5, label: "Fr", full: "Freitag" },
  { id: 6, label: "Sa", full: "Samstag" },
  { id: 0, label: "So", full: "Sonntag" },
] as const;
export type HabitWeekday = (typeof HABIT_WEEKDAYS)[number]["id"];
export const EVERY_HABIT_DAY: readonly HabitWeekday[] = HABIT_WEEKDAYS.map((day) => day.id);
type HabitSchedule = { from: string; weekdays: HabitWeekday[] };

export type Habit = {
  id: string;
  name: string; // max. 60 Zeichen
  createdAt: string; // ISO
  schedules?: HabitSchedule[]; // effective local dates; previous schedules remain intact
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

function validCalendarDate(key: unknown): key is string {
  if (!isDateKey(key)) return false;
  const date = new Date(key + "T12:00:00");
  return Number.isFinite(date.getTime()) && dateKeyOffset(0, date) === key;
}

function normalizeWeekdays(value: unknown): HabitWeekday[] {
  return Array.isArray(value) ? EVERY_HABIT_DAY.filter((day) => value.includes(day)) : [];
}

function normalizeHabitSchedules(value: unknown): HabitSchedule[] {
  if (!Array.isArray(value)) return [];
  const found = new Map<string, HabitSchedule>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || !validCalendarDate(entry.from)) continue;
    const weekdays = normalizeWeekdays(entry.weekdays);
    if (weekdays.length) found.set(entry.from, { from: entry.from, weekdays });
  }
  return [...found.values()].sort((a, b) => a.from.localeCompare(b.from));
}

export function habitWeekdaysOn(habit: Habit, key: string): readonly HabitWeekday[] {
  let days = EVERY_HABIT_DAY;
  for (const schedule of habit.schedules ?? []) {
    if (schedule.from > key) break;
    days = schedule.weekdays;
  }
  return days;
}

export function habitIsPlannedOn(habit: Habit, key: string): boolean {
  if (!validCalendarDate(key)) return false;
  const day = new Date(key + "T12:00:00").getDay();
  return habitWeekdaysOn(habit, key).some((entry) => entry === day);
}

/** Changes are prospective: day already in progress and its past remain unchanged. */
export function setHabitWeekdays(
  store: HabitStore,
  id: string,
  weekdays: readonly HabitWeekday[],
  now = new Date(),
): HabitStore | string {
  const habit = store.habits.find((entry) => entry.id === id);
  const days = normalizeWeekdays(weekdays);
  if (!habit) return "Gewohnheit nicht gefunden";
  if (!days.length || days.length !== new Set(weekdays).size)
    return "Wähle mindestens einen gültigen Wochentag";
  if (!Number.isFinite(now.getTime())) return "Ungültiges Datum";
  const from = dateKeyOffset(-1, now);
  const schedules = (habit.schedules ?? []).filter((entry) => entry.from !== from);
  if (schedules.length >= 1000)
    return "Zu viele Planänderungen; bisherige Historie bleibt erhalten";
  const changed = normalizeHabitSchedules([...schedules, { from, weekdays: days }]);
  return {
    ...store,
    habits: store.habits.map((entry) =>
      entry.id === id ? { ...entry, schedules: changed } : entry,
    ),
  };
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
        const schedules = normalizeHabitSchedules((h as Habit).schedules);
        store.habits.push({
          id: (h as Habit).id,
          name: (h as Habit).name.slice(0, MAX_HABIT_NAME),
          createdAt: typeof (h as Habit).createdAt === "string" ? (h as Habit).createdAt : "",
          ...(schedules.length ? { schedules } : {}),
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
  weekdays?: readonly HabitWeekday[],
): HabitStore | string {
  const days = weekdays === undefined ? undefined : normalizeWeekdays(weekdays);
  if (days && (!days.length || days.length !== new Set(weekdays).size))
    return "Wähle mindestens einen gültigen Wochentag";
  if (!Number.isFinite(now.getTime())) return "Ungültiges Datum";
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
      {
        id: `h${now.getTime().toString(36)}`,
        name: trimmed,
        createdAt: now.toISOString(),
        ...(days ? { schedules: [{ from: dateKeyOffset(0, now), weekdays: days }] } : {}),
      },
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
  const habit = store.habits.find((entry) => entry.id === id);
  if (!habit) return store;
  const dates = new Set(store.checks[id] ?? []);
  const key = isDateKey(dateKey) ? dateKey : dateKeyOffset(0, now);
  if (dates.has(key)) dates.delete(key);
  else if (!habit.schedules?.length || habitIsPlannedOn(habit, key)) dates.add(key);
  else return store;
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

/** Planned days only count toward the streak; days off never fabricate a completion. */
export function scheduledHabitStreak(
  habit: Habit,
  dates: readonly string[],
  now = new Date(),
): number {
  if (!habit.schedules?.length) return habitStreak(dates, now);
  const today = dateKeyOffset(0, now);
  const valid = dates.filter((key) => validCalendarDate(key) && key <= today).sort();
  if (!valid.length) return 0;
  const set = new Set(valid);
  let streak = 0;
  for (let offset = 0; offset < 36600; offset++) {
    const key = dateKeyOffset(offset, now);
    if (key < valid[0]) break;
    if (!habitIsPlannedOn(habit, key)) continue;
    if (!set.has(key)) {
      if (offset === 0) continue;
      break;
    }
    streak++;
  }
  return streak;
}
export function formatHabitLine(habit: Habit, store: HabitStore, now: Date = new Date()): string {
  const dates = store.checks[habit.id] ?? [];
  const streak = scheduledHabitStreak(habit, dates, now);
  const today = dateKeyOffset(0, now);
  const doneToday = dates.includes(today);
  const todayLabel = doneToday
    ? "heute erledigt"
    : habitIsPlannedOn(habit, today)
      ? "heute offen"
      : "heute frei";
  return `${habit.name}: ${todayLabel} · Streak ${streak}`;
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
