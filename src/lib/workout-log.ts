import { localDateKey } from "./training-dates";
import { historyExercise } from "./workout-history";

type Saved = { created_at: string; exercise_id: string | null };

const at = (day: string) => new Date(`${day}T12:00:00`);
const back = (day: string, days: number) => {
  const date = at(day);
  date.setDate(date.getDate() - days);
  return localDateKey(date);
};

/** Saved workouts under the local day they were saved on, the newest day first. */
export function workoutDays<T extends Saved>(rows: readonly T[]): { day: string; rows: T[] }[] {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const time = Date.parse(row.created_at);
    if (!Number.isFinite(time)) continue;
    const day = localDateKey(new Date(time));
    days.set(day, [...(days.get(day) ?? []), row]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, saved]) => ({
      day,
      rows: saved.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    }));
}

/** Seven days in a row, the last of them `weeks` weeks before today. */
export const workoutWeek = (today: string, weeks: number) =>
  Array.from({ length: 7 }, (_, index) => back(today, weeks * 7 + 6 - index));

/** How many weeks one can go back until the oldest saved day is shown. */
export function workoutWeeksBack(oldest: string | undefined, today: string): number {
  if (!oldest || oldest >= today) return 0;
  return Math.floor(Math.round((+at(today) - +at(oldest)) / 86_400_000) / 7);
}

/** "Heute", "Gestern", or the weekday with its date; the year only when it is another one. */
export function dayName(day: string, today: string): string {
  if (day === today) return "Heute";
  if (day === back(today, 1)) return "Gestern";
  return at(day).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  });
}

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("de-DE")
    .trim();

/** Every word has to be found in the name of the exercise or in the local date. */
export function searchWorkouts<T extends Saved>(rows: readonly T[], query: string): T[] {
  const words = plain(query);
  if (!words) return [...rows];
  return rows.filter((row) => {
    const date = new Date(row.created_at).toLocaleDateString("de-DE", {
      weekday: "long",
      day: "numeric",
      month: "numeric",
      year: "numeric",
    });
    const text = plain(`${historyExercise(row.exercise_id).name} ${date}`);
    return words.split(/\s+/).every((word) => text.includes(word));
  });
}
