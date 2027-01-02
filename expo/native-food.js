import { bodyToday, validBodyDay } from "./native-body";
import { readMeal } from "./foods";

export const FOOD_MEALS = [
  ["breakfast", "Frühstück", 11],
  ["lunch", "Mittagessen", 15],
  ["snack", "Zwischendurch", 17],
  ["dinner", "Abendessen", 24],
];
const uuid = (value) =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const amount = (v, max) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
const fields = ["id", "day", "meal", "name", "grams", "kcal", "protein", "carbs", "fat"];
const STORAGE_LIMIT = 16000,
  ROW_LIMIT = 80;
const one = (n) => Math.round(n * 10) / 10;
const mealValid = (meal) => FOOD_MEALS.some(([id]) => id === meal);
export const nativeMealNow = (now = new Date()) =>
  FOOD_MEALS.find(([, , until]) => now.getHours() < until)?.[0] ?? "dinner";
export function foodDay(back = 0, now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() - back);
  return bodyToday(d);
}
export function validFoodRow(row) {
  return (
    !!row &&
    typeof row === "object" &&
    !Array.isArray(row) &&
    Object.keys(row).length === fields.length &&
    fields.every((k) => Object.hasOwn(row, k)) &&
    uuid(row.id) &&
    validBodyDay(row.day) &&
    mealValid(row.meal) &&
    typeof row.name === "string" &&
    row.name.length > 0 &&
    row.name.length <= 120 &&
    Number.isInteger(row.grams) &&
    row.grams >= 1 &&
    row.grams <= 5000 &&
    amount(row.kcal, 100000) &&
    [row.protein, row.carbs, row.fat].every((v) => amount(v, 10000))
  );
}
export function validFoodRows(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= ROW_LIMIT &&
    rows.every(validFoodRow) &&
    new Set(rows.map((r) => r.id)).size === rows.length &&
    JSON.stringify(rows).length <= STORAGE_LIMIT
  );
}
export function recognizeNativeMeal(words) {
  if (typeof words !== "string" || words.length > 400) return { found: [], unknown: [] };
  const parsed = readMeal(words);
  return {
    found: parsed.found.filter(
      ({ grams }) => Number.isInteger(grams) && grams > 0 && grams <= 5000,
    ),
    unknown: parsed.unknown,
  };
}
export function makeFoodRows(words, day, meal, id) {
  const parsed = recognizeNativeMeal(words);
  if (!parsed.found.length || parsed.unknown.length || !validBodyDay(day) || !mealValid(meal))
    throw Error("Bitte Lebensmittel und Mengen prüfen.");
  const rows = parsed.found.map(({ food, grams }) => {
    const share = grams / 100;
    return {
      id: id(),
      day,
      meal,
      name: food.name,
      grams,
      kcal: Math.round(food.kcal * share),
      protein: one(food.protein * share),
      carbs: one(food.carbs * share),
      fat: one(food.fat * share),
    };
  });
  if (!validFoodRows(rows)) throw Error("Bitte weniger Lebensmittel auf einmal eintragen.");
  return rows;
}
export function foodTotals(rows) {
  const t = rows.reduce(
    (a, r) => ({
      kcal: a.kcal + r.kcal,
      protein: a.protein + r.protein,
      carbs: a.carbs + r.carbs,
      fat: a.fat + r.fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { kcal: t.kcal, protein: one(t.protein), carbs: one(t.carbs), fat: one(t.fat) };
}
export function createFoodStore(storage) {
  const queues = new Map();
  const key = (owner) => {
    if (!uuid(owner)) throw Error("Ungültiges Konto.");
    return "tools.food." + owner;
  };
  const ensure = (current) => {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  };
  async function get(k) {
    const raw = await storage.getItemAsync(k);
    if (raw !== null && (typeof raw !== "string" || raw.length > STORAGE_LIMIT))
      throw Error("Gerätedaten nicht lesbar.");
    let rows;
    try {
      rows = raw === null ? [] : JSON.parse(raw);
    } catch {
      throw Error("Gerätedaten nicht lesbar.");
    }
    if (!validFoodRows(rows)) throw Error("Gerätedaten nicht lesbar.");
    return rows;
  }
  function queue(owner, current, change) {
    const k = key(owner);
    const job = (queues.get(k) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        ensure(current);
        const rows = await get(k);
        ensure(current);
        if (!change) return rows;
        const next = change(rows);
        if (!validFoodRows(next))
          throw Error("Geräteliste voll oder ungültig. Bestehende Einträge bleiben unverändert.");
        ensure(current);
        await storage.setItemAsync(k, JSON.stringify(next));
        ensure(current);
        return next;
      });
    queues.set(k, job);
    const clear = () => {
      if (queues.get(k) === job) queues.delete(k);
    };
    void job.then(clear, clear);
    return job;
  }
  return {
    read: (owner, current) => queue(owner, current),
    add: (owner, current, entries) =>
      queue(owner, current, (rows) => {
        if (!validFoodRows(entries) || !entries.length) throw Error("Ungültiger Eintrag.");
        return [...rows, ...entries];
      }),
    remove: (owner, current, entry) =>
      queue(owner, current, (rows) => {
        if (!validFoodRow(entry) || !rows.some((r) => fields.every((k) => r[k] === entry[k])))
          throw Error("Eintrag wurde bereits geändert.");
        return rows.filter((r) => r.id !== entry.id);
      }),
  };
}
