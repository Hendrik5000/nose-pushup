import { answerMiraCalculationCommand } from "./mira-local-metric";
import { WARMUPS } from "./training-tools";
import { answerMiraStrengthCommand } from "./mira-strength-operation";
import { answerMiraRecipeCommand } from "./mira-recipe-operation";
import { answerStudioTextCommand } from "./studio-text";
import { answerMiraRaceCommand } from "./mira-race-operation";
import type { MiraVisualAnswer } from "./mira-visual-answer";

export type MiraLocalToolAnswer = { reply: string; visual?: MiraVisualAnswer };
/** Real local tool calculations. Explicit, bounded inputs only; no account or provider access. */
export function answerMiraLocalTool(input: string): MiraLocalToolAnswer | null {
  // Explicit text commands are local even when their supplied text is invalid or too long.
  const studioText = answerStudioTextCommand(input);
  if (studioText !== null) return { reply: studioText };
  const race = answerMiraRaceCommand(input);
  if (race !== null) return { reply: race };
  const strength = answerMiraStrengthCommand(input);
  if (strength !== null) return strength;
  const recipe = answerMiraRecipeCommand(input);
  if (recipe !== null) return recipe;
  const clean = input.trim();
  if (!clean || clean.length > 2000) return null;
  const question = clean.replace(/\?$/, "").trim();
  const calculation = answerMiraCalculationCommand(clean);
  if (calculation !== null) return calculation;

  const warmup = /^aufwärmen für (liegestütze|kniebeugen|sit-ups|plank|burpees|gewichte)$/i.exec(
    question,
  );
  if (warmup) {
    const entry = Object.values(WARMUPS).find(
      (one) => one.name.toLocaleLowerCase("de-DE") === warmup[1].toLocaleLowerCase("de-DE"),
    );
    if (!entry) return null;
    return {
      reply: `Aufwärmen für ${entry.name}: ${entry.moves.reduce((sum, move) => sum + move.seconds, 0)} Sekunden. Locker beginnen.`,
      visual: {
        type: "steps",
        schemaVersion: 1,
        title: `Aufwärmen · ${entry.name}`,
        items: entry.moves.map((move) => ({
          label: `${move.name} · ${move.seconds} s`,
          detail: move.how,
        })),
      },
    };
  }
  return null;
}
