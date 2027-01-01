import assert from "node:assert/strict";
import { parseMiraAnswer } from "./mira-answer-markdown.ts";
import { createMiraRevealPlan } from "./mira-reveal-plan.ts";
const sample = [
  "## Hallo",
  "Das ist **ein Test**.",
  "1. eins\n2. zwei",
  "> Text",
  "---",
  "| A | B |\n| --- | --- |\n| 1 | 2 |",
  "\x60\x60\x60js\nconst a=1;\n\x60\x60\x60",
].join("\n\n");
assert.deepEqual(
  parseMiraAnswer(sample).map((b) => b.type),
  ["heading", "paragraph", "list", "quote", "divider", "table", "code"],
);
for (const text of [sample, "Hallo 👋", "Ein Satz. ".repeat(200)]) {
  const plan = createMiraRevealPlan(text);
  assert.equal(plan.boundaries.at(-1), text.length);
  assert(plan.durationMs >= 420 && plan.durationMs <= 1800);
  for (const i of plan.boundaries) assert(!text.slice(0, i).endsWith("**ein "));
}
console.log("Mira Markdown und Timing OK");
import { readMeal } from "./foods.ts";
for (const example of ["Müsli mit Milch", "2 Brötchen mit Käse", "200 g Quark und Banane"]) {
  const meal = readMeal(example);
  assert(meal.found.length >= 2, example);
  console.log(
    example,
    meal.found.map((x) => x.food.name),
  );
}
