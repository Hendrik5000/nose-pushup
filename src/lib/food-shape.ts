/** What a saved food diary looks like, and nothing else that would need the storage. */
export const MEALS = [
  { id: "breakfast", label: "Frühstück", until: 11 },
  { id: "lunch", label: "Mittagessen", until: 15 },
  { id: "snack", label: "Zwischendurch", until: 17 },
  { id: "dinner", label: "Abendessen", until: 24 },
] as const;
export type MealId = (typeof MEALS)[number]["id"];

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number };
export type FoodEntry = Nutrients & { id: string; name: string; grams: number; meal: MealId };
export type FoodLog = Record<string, FoodEntry[]>;

const amount = (value: unknown, most: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= most;

export function isFoodEntry(value: unknown): value is FoodEntry {
  if (typeof value !== "object" || value === null) return false;
  const row = value as FoodEntry;
  return (
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    row.name.length <= 120 &&
    MEALS.some(({ id }) => id === row.meal) &&
    amount(row.grams, 10_000) &&
    amount(row.kcal, 100_000) &&
    [row.protein, row.carbs, row.fat].every((value) => amount(value, 10_000))
  );
}

export const isFoodLog = (value: unknown): value is FoodLog =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.entries(value).every(
    ([day, entries]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(entries) && entries.every(isFoodEntry),
  );
