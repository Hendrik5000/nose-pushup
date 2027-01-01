import { spotlightAnswer } from "./spotlight-answer.ts";
import type { MiraVisualMetricGrid } from "./mira-visual-answer.ts";

/** One shared, deterministic calculation response. No account data or provider. */
export function answerMiraCalculationCommand(input: string): {
  reply: string;
  visual: MiraVisualMetricGrid;
} | null {
  const clean = input.trim();
  const question = clean.replace(/\?$/, "").trim();
  const expression = question.replace(/^(?:bitte )?(?:berechne|rechne um|rechne|was ist)\s+/i, "");
  const answer = spotlightAnswer(expression);
  if (!answer) return null;
  const title = answer.kind === "conversion" ? "Einheitenumrechnung" : "Taschenrechner";
  const detail = answer.approximate ? "Gerundet. Lokal berechnet." : "Lokal berechnet.";
  return {
    reply: `Ergebnis: ${answer.text}. ${detail}`,
    visual: {
      type: "metricGrid",
      schemaVersion: 1,
      title,
      items: [
        { label: "Ergebnis", value: answer.text, detail },
        { label: "Quelle", value: "Alo-Werkzeug" },
      ],
    },
  };
}
