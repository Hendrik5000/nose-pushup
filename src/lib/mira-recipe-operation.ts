import { ingredients } from "./studio-recipe.ts";

const HELP = "Bitte Ausgangs- und Zielportionen sowie Zutaten pro Zeile angeben.";
const LINE_HELP = "1 bis 20 Zutaten mit maximal 120 Zeichen angeben.";

/** Scale only explicit current-message ingredient lines, using the existing Studio arithmetic. */
export function answerMiraRecipeCommand(input: string) {
  const clean = input.trim();
  if (!/^rezept von(?:\s+[+-]?\d|\s*:|$)/i.test(clean)) return null;
  if (clean.length > 2000) return { reply: LINE_HELP };
  const recipe = /^rezept von (\d{1,3}) auf (\d{1,3}) portionen[:\s]*\n([\s\S]+)$/i.exec(clean);
  if (recipe)
    try {
      const raw = recipe[3];
      const inputLines = raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (inputLines.length > 20 || inputLines.some((line) => line.length > 120))
        return { reply: LINE_HELP };
      const lines = ingredients(raw, Number(recipe[1]), Number(recipe[2]));
      return {
        reply:
          `Für ${recipe[2]} Portionen:\n${lines.map((line) => "- " + line).join("\n")}` +
          "\nNur führende Dezimalzahlen wurden umgerechnet; andere Angaben bleiben unverändert.",
        ...(lines.length >= 2 && lines.length <= 8 && lines.every((line) => line.length <= 60)
          ? {
              visual: {
                type: "list" as const,
                schemaVersion: 1 as const,
                title: `Rezept · ${recipe[2]} Portionen`,
                items: lines.map((label) => ({ label })),
              },
            }
          : {}),
      };
    } catch (error) {
      return { reply: error instanceof Error ? error.message : "Portionen und Zutaten prüfen." };
    }
  return { reply: HELP };
}
