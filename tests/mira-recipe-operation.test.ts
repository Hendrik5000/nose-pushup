import assert from "node:assert/strict";
import test from "node:test";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers.ts";
import { answerMiraRecipeCommand } from "../src/lib/mira-recipe-operation.ts";
import { ingredients } from "../src/lib/studio-recipe.ts";
import { ingredients as studioIngredients } from "../src/lib/studio.ts";

test("shared recipe parser keeps exact Web Studio arithmetic and Mira list reply", () => {
  assert.equal(ingredients, studioIngredients);
  const command = "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser";
  const expected = {
    reply:
      "Für 4 Portionen:\n- 200 g Mehl\n- 400 ml Wasser\n" +
      "Nur führende Dezimalzahlen wurden umgerechnet; andere Angaben bleiben unverändert.",
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Rezept · 4 Portionen",
      items: [{ label: "200 g Mehl" }, { label: "400 ml Wasser" }],
    },
  };
  assert.deepEqual(answerMiraLocalTool(command), expected);
  assert.deepEqual(answerMiraRecipeCommand(command), expected);
  assert.deepEqual(
    studioIngredients("1,5 EL Öl\n2.5 TL Salz\n1/2 Zitrone\nSalz nach Geschmack", 4, 2),
    ["0,75 EL Öl", "1,25 TL Salz", "1/2 Zitrone", "Salz nach Geschmack"],
  );
  for (const command of [
    "Rezept von 2 auf 4 Portionen:\n100 g Mehl",
    "Rezept von 1 auf 100 Portionen:\n1 g Mehl",
    "Rezept von 100 auf 1 Portionen:\n1 g Mehl",
    "Rezept von 2 auf 4 Portionen:\n" + Array(9).fill("1 g Mehl").join("\n"),
    "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n" + "x".repeat(61),
  ])
    assert.deepEqual(answerMiraLocalTool(command), answerMiraRecipeCommand(command));
  assert.equal(
    answerMiraRecipeCommand(
      "Rezept von 2 auf 4 Portionen:\n" + Array(9).fill("1 g Mehl").join("\n"),
    )?.visual,
    undefined,
  );
});

test("explicit invalid recipe commands remain local, bounded and do not alter other tools", () => {
  for (const command of [
    "Rezept von 0 auf 2 Portionen:\n100 g Mehl",
    "Rezept von 1 auf 101 Portionen:\n100 g Mehl",
    "Rezept von 1 auf 2 Portionen:",
    "Rezept von 1 auf 2 Portionen:\n" + Array(21).fill("1 g Mehl").join("\n"),
    "Rezept von 1 auf 2 Portionen:\n" + "x".repeat(121),
    "Rezept von 1 auf 2 Portionen:\n" + "x".repeat(2001),
  ]) {
    const local = answerMiraLocalTool(command);
    assert.ok(local);
    assert.equal(local.visual, undefined);
    assert.doesNotMatch(local.reply, /^Für /);
  }
  assert.equal(answerMiraRecipeCommand("Rezept von Oma für morgen"), null);
  assert.match(answerMiraLocalTool("Berechne 17 * 24")?.reply ?? "", /408/);
  assert.match(answerMiraLocalTool("1RM 100 kg x 5")?.reply ?? "", /116,67/);
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: ohne Geräte; 2:00, 45, 122")?.reply ?? "",
    /4:47/,
  );
});
