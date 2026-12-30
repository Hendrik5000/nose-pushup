import assert from "node:assert/strict";
import test from "node:test";
import {
  foodEntry,
  foodWeek,
  mealNow,
  nutrients,
  resized,
  total,
  usualFood,
  withDay,
  type FoodLog,
} from "../src/lib/food-log";
import { isFoodLog } from "../src/lib/food-shape";
import { findFoods, FOODS, readMeal } from "../src/lib/foods";
import { importLocalData } from "../src/lib/local-store";

test("a sentence becomes foods with amounts, and what is unknown is named", () => {
  const read = readMeal("2 Brötchen mit Käse und 200 g Quark, Zauberkuchen");
  assert.equal(read.found.length, 3);
  assert.match(read.found[0].food.name, /Brötchen/);
  assert.equal(read.found[0].grams, 2 * read.found[0].food.portion);
  assert.equal(read.found[2].grams, 200);
  assert.deepEqual(read.unknown, ["Zauberkuchen"]);
  assert.equal(readMeal("0,5 l Milch").found[0].grams, 500);
  assert.equal(readMeal("ein halber Apfel").found.length, 1);
  assert.deepEqual(readMeal("  "), { found: [], unknown: [] });
});

test("every food has plausible values and can be found by its name", () => {
  assert.ok(FOODS.length > 100);
  assert.equal(new Set(FOODS.map(({ id }) => id)).size, FOODS.length);
  for (const food of FOODS) {
    const energy = food.protein * 4 + food.carbs * 4 + food.fat * 9;
    assert.ok(food.protein + food.carbs + food.fat <= 101, food.name);
    // Alcohol brings energy of its own, and so does a little fibre.
    if (/Bier|Wein|Sekt/.test(food.name)) continue;
    assert.ok(
      Math.abs(energy - food.kcal) <= Math.max(25, food.kcal * 0.25),
      `${food.name} ${energy}`,
    );
    assert.ok(food.portion > 0, food.name);
    assert.ok(findFoods(food.name).includes(food), food.name);
  }
});

test("sums and other amounts come from the same values", () => {
  const per100 = { name: "Quark", kcal: 67, protein: 12, carbs: 4, fat: 0.2 };
  assert.deepEqual(nutrients(per100, 200), { kcal: 134, protein: 24, carbs: 8, fat: 0.4 });
  const entry = foodEntry(per100, 100, "snack");
  assert.deepEqual(resized(entry, 200).kcal, 134);
  assert.deepEqual(total([entry, entry]), { kcal: 134, protein: 24, carbs: 8, fat: 0.4 });
});

test("the diary keeps its days apart and forgets empty ones", () => {
  const apple = foodEntry(
    { name: "Apfel", kcal: 52, protein: 0.3, carbs: 11, fat: 0.4 },
    150,
    "snack",
  );
  const log: FoodLog = withDay({}, "2026-12-30", [apple]);
  assert.ok(isFoodLog(log));
  assert.deepEqual(withDay(log, "2026-12-30", []), {});
  assert.equal(isFoodLog({ "2026-12-30": [{ ...apple, kcal: "viel" }] }), false);
  assert.equal(isFoodLog({ gestern: [apple] }), false);
  const week = foodWeek(log, new Date(2026, 11, 30, 12));
  assert.equal(week.length, 7);
  assert.equal(week[6].sum?.kcal, 78);
  assert.equal(week[5].sum, null);
  assert.deepEqual(
    usualFood(log, "snack").map(({ name }) => name),
    ["Apfel"],
  );
  assert.equal(mealNow(new Date(2026, 0, 1, 8)), "breakfast");
  assert.equal(mealNow(new Date(2026, 0, 1, 23)), "dinner");
});

test("a diary without an owner is never taken over from a backup", () => {
  const written: string[] = [];
  const storage = {
    length: 0,
    key: () => null,
    getItem: () => null,
    setItem: (key: string) => void written.push(key),
    removeItem: () => {},
  };
  const result = importLocalData({ entries: { "alo-local:food-log": {} } }, storage);
  assert.equal(result.imported, 0);
  assert.deepEqual(written, []);
});
