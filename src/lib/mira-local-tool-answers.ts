import { spotlightAnswer } from "./spotlight-answer";
import { oneRepMax, platesFor, WARMUPS } from "./training-tools";
import { ingredients } from "./studio";
import { answerStudioTextCommand } from "./studio-text";
import { answerMiraRaceCommand } from "./mira-race-operation";
import type { MiraVisualAnswer } from "./mira-visual-answer";

export type MiraLocalToolAnswer = { reply: string; visual?: MiraVisualAnswer };
const amount = (text: string) => Number(text.replace(",", "."));
const format = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const metric = (
  title: string,
  value: string,
  label: string,
  detail?: string,
): MiraLocalToolAnswer => ({
  reply: `${label}: ${value}.${detail ? " " + detail : ""}`,
  visual: {
    type: "metricGrid",
    schemaVersion: 1,
    title,
    items: [
      { label, value, ...(detail ? { detail } : {}) },
      { label: "Quelle", value: "Alo-Werkzeug" },
    ],
  },
});

/** Real local tool calculations. Explicit, bounded inputs only; no account or provider access. */
export function answerMiraLocalTool(input: string): MiraLocalToolAnswer | null {
  // Explicit text commands are local even when their supplied text is invalid or too long.
  const studioText = answerStudioTextCommand(input);
  if (studioText !== null) return { reply: studioText };
  const race = answerMiraRaceCommand(input);
  if (race !== null) return { reply: race };
  const clean = input.trim();
  if (!clean || clean.length > 2000) return null;
  const question = clean.replace(/\?$/, "").trim();
  const expression = question.replace(/^(?:bitte )?(?:berechne|rechne um|rechne|was ist)\s+/i, "");
  const answer = spotlightAnswer(expression);
  if (answer)
    return metric(
      answer.kind === "conversion" ? "Einheitenumrechnung" : "Taschenrechner",
      answer.text,
      "Ergebnis",
      answer.approximate ? "Gerundet. Lokal berechnet." : "Lokal berechnet.",
    );

  const max =
    /^(?:1rm|maximalkraft)[: ]+([\d.,]+)\s*kg\s*(?:x|×|mit)\s*(\d{1,2})(?:\s*(?:wdh|wiederholungen))?$/i.exec(
      question,
    );
  if (max) {
    const value = oneRepMax(amount(max[1]), Number(max[2]));
    return value === null
      ? { reply: "Bitte ein Gewicht und 1 bis 12 Wiederholungen eingeben." }
      : metric(
          "Maximalkraft",
          `${format(value)} kg`,
          "Geschätztes 1RM",
          "Epley-Schätzung, kein tatsächlich gemessener Bestwert.",
        );
  }

  const plates =
    /^(?:hantelscheiben|scheiben)[: ]+([\d.,]+)\s*kg\s*(?:mit|bei)\s*([\d.,]+)\s*kg\s*(?:stange|langhantel)$/i.exec(
      question,
    );
  if (plates) {
    const result = platesFor(amount(plates[1]), amount(plates[2]));
    if (!result) return { reply: "Bitte Gesamtgewicht und Stangengewicht prüfen." };
    const each = result.side.length ? result.side.map(format).join(" + ") + " kg" : "Keine";
    return {
      reply: `Pro Seite: ${each}. Gesamtgewicht: ${format(result.total)} kg.${result.rest ? ` Differenz: ${format(result.rest)} kg.` : ""}`,
      visual: {
        type: "metricGrid",
        schemaVersion: 1,
        title: "Hantelscheiben",
        items: [
          { label: "Pro Seite", value: `${result.side.length} Scheiben` },
          { label: "Gesamtgewicht", value: `${format(result.total)} kg` },
          { label: "Differenz zum Ziel", value: `${format(result.rest)} kg` },
        ],
      },
    };
  }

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
  const recipe = /^rezept von (\d{1,3}) auf (\d{1,3}) portionen[:\s]*\n([\s\S]+)$/i.exec(clean);
  if (recipe)
    try {
      const raw = recipe[3];
      const inputLines = raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (inputLines.length > 20 || inputLines.some((line) => line.length > 120))
        return { reply: "1 bis 20 Zutaten mit maximal 120 Zeichen angeben." };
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
  return null;
}
