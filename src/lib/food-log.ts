import type { Food } from "./foods";
import {
  isFoodLog,
  MEALS,
  type FoodEntry,
  type FoodLog,
  type MealId,
  type Nutrients,
} from "./food-shape";
import { readLocal, writeLocal } from "./local-store";
import { dateKeyOffset } from "./sleep-log";

export { MEALS, type FoodEntry, type FoodLog, type MealId, type Nutrients } from "./food-shape";

/** What somebody ate. Stays on this device, like water and sleep written down by hand. */
export const FOOD_LOG_KEY = "food-log";
export const FOOD_LOG_EVENT = "alo-food-log";
const DAYS_KEPT = 120;
const ENTRIES_PER_DAY = 60;

export const mealNow = (now = new Date()): MealId =>
  MEALS.find(({ until }) => now.getHours() < until)?.id ?? "dinner";

const one = (value: number) => Math.round(value * 10) / 10;

/** The values of an amount, from what 100 g hold. */
export function nutrients(per100: Nutrients, grams: number): Nutrients {
  const share = grams / 100;
  return {
    kcal: Math.round(per100.kcal * share),
    protein: one(per100.protein * share),
    carbs: one(per100.carbs * share),
    fat: one(per100.fat * share),
  };
}

export const foodEntry = (
  food: Pick<Food, "name" | keyof Nutrients>,
  grams: number,
  meal: MealId,
): FoodEntry => ({
  id: crypto.randomUUID(),
  name: food.name,
  grams,
  meal,
  ...nutrients(food, grams),
});

export function total(entries: readonly Nutrients[]): Nutrients {
  const sum = entries.reduce<Nutrients>(
    (all, { kcal, protein, carbs, fat }) => ({
      kcal: all.kcal + kcal,
      protein: all.protein + protein,
      carbs: all.carbs + carbs,
      fat: all.fat + fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { kcal: sum.kcal, protein: one(sum.protein), carbs: one(sum.carbs), fat: one(sum.fat) };
}

export function readFoodLog(): FoodLog {
  const saved = readLocal<unknown>(FOOD_LOG_KEY, {});
  return isFoodLog(saved) ? saved : {};
}

/** The log with one day replaced. Empty days and very old ones are left out. */
export function withDay(log: FoodLog, day: string, entries: readonly FoodEntry[]): FoodLog {
  const next = { ...log, [day]: entries.slice(-ENTRIES_PER_DAY) };
  return Object.fromEntries(
    Object.entries(next)
      .filter(([, list]) => list.length > 0)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-DAYS_KEPT),
  );
}

/** Changes one day as it is saved right now, so two open tabs do not lose each other's food. */
export function changeDay(
  day: string,
  change: (entries: readonly FoodEntry[]) => readonly FoodEntry[],
): boolean {
  const log = readFoodLog();
  const saved = writeLocal(FOOD_LOG_KEY, withDay(log, day, change(log[day] ?? [])));
  if (saved && typeof window !== "undefined") window.dispatchEvent(new Event(FOOD_LOG_EVENT));
  return saved;
}

/** What was eaten most often lately, each once, for a single tap. */
export function usualFood(log: FoodLog, meal: MealId, limit = 6): FoodEntry[] {
  const seen = new Map<string, { entry: FoodEntry; count: number }>();
  for (const day of Object.keys(log).sort().slice(-30))
    for (const entry of log[day]) {
      const before = seen.get(entry.name);
      // What belongs to this meal counts double.
      seen.set(entry.name, { entry, count: (before?.count ?? 0) + (entry.meal === meal ? 2 : 1) });
    }
  return [...seen.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(({ entry }) => entry);
}

/** Seven days up to today; null where nothing was written down. */
export function foodWeek(log: FoodLog, now = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = dateKeyOffset(6 - index, now);
    return { day, sum: log[day]?.length ? total(log[day]) : null };
  });
}

/** The same food in another amount. */
export function resized(entry: FoodEntry, grams: number): FoodEntry {
  const share = entry.grams > 0 ? grams / entry.grams : 1;
  return {
    ...entry,
    grams,
    kcal: Math.round(entry.kcal * share),
    protein: one(entry.protein * share),
    carbs: one(entry.carbs * share),
    fat: one(entry.fat * share),
  };
}
