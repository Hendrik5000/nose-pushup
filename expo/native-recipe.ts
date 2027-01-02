import { ingredients } from "./studio-recipe";
import type { ShoppingRow } from "./native-daily-tools";

export type LocalRecipe = {
  id: string;
  title: string;
  base: number;
  raw: string;
  method: string;
};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const control = (v: string, block = false) =>
  Array.from(v).some((char) => {
    const code = char.charCodeAt(0);
    return (code < 32 && !(block && (code === 9 || code === 10))) || (code >= 127 && code <= 159);
  });
const cleanLine = (v: unknown, length: number): v is string =>
  typeof v === "string" && !!v && v.trim() === v && v.length <= length && !control(v);
const cleanBlock = (v: unknown, length: number): v is string =>
  typeof v === "string" && v.trim() === v && v.length <= length && !control(v, true);
export function validRecipes(rows: unknown): rows is LocalRecipe[] {
  if (!Array.isArray(rows) || rows.length > 15) return false;
  try {
    return (
      rows.every((r) => {
        if (
          !r ||
          Object.keys(r).length !== 5 ||
          typeof r.id !== "string" ||
          !uuid.test(r.id) ||
          !cleanLine(r.title, 100) ||
          !cleanBlock(r.raw, 2500) ||
          !cleanBlock(r.method, 2000)
        )
          return false;
        ingredients(r.raw, r.base, r.base);
        return true;
      }) && new Set(rows.map((r) => r.id)).size === rows.length
    );
  } catch {
    return false;
  }
}
export function makeRecipe(
  id: string,
  title: string,
  base: number,
  raw: string,
  method: string,
): LocalRecipe {
  const normalized = (s: string) => s.replace(/\r\n?/g, "\n").trim();
  const recipe = {
    id,
    title: title.trim(),
    base,
    raw: normalized(raw),
    method: normalized(method),
  };
  if (!validRecipes([recipe])) throw Error("Rezept, Portionen und Zutaten prüfen.");
  return recipe;
}
// Transfer actual scaled ingredient lines together. Never run the free-form shopping splitter,
// which would break decimal commas or ingredient names containing 'und'.
export function recipeToShopping(
  rows: ShoppingRow[],
  recipe: LocalRecipe,
  target: number,
): ShoppingRow[] {
  if (!validRecipes([recipe])) throw Error("Rezept nicht lesbar.");
  const next = rows.map((r) => ({ ...r }));
  for (const name of ingredients(recipe.raw, recipe.base, target)) {
    if (!cleanLine(name, 80))
      throw Error("Zutat für die Einkaufsliste auf maximal 80 Zeichen kürzen.");
    const index = next.findIndex(
      (r) => r.name.toLocaleLowerCase("de") === name.toLocaleLowerCase("de"),
    );
    if (index < 0) next.push({ name, done: false });
    else if (next[index].done) next[index] = { ...next[index], done: false };
  }
  if (next.length > 25) throw Error("Maximal 25 Artikel auf einmal.");
  return next;
}
