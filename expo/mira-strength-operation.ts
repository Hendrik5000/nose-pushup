import { oneRepMax, platesFor } from "./training-tools.ts";

const MAX_HELP = "Bitte ein Gewicht und 1 bis 12 Wiederholungen eingeben.";
const PLATES_HELP = "Bitte Gesamtgewicht und Stangengewicht prüfen.";
const amount = (text: string) => Number(text.replace(",", "."));
const format = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });

/** Explicit numeric estimates only. Never reads training data, saves an entry or recommends a load. */
export function answerMiraStrengthCommand(input: string) {
  const clean = input.trim();
  const question = clean.replace(/\?$/, "").trim();
  const maxCommand = /^(?:1rm|maximalkraft)(?:\s*:|\s+[+-]?[\d.,]|$)/i.test(question);
  const platesCommand = /^(?:hantelscheiben|scheiben)(?:\s*:|\s+[+-]?[\d.,]|$)/i.test(question);
  if (!maxCommand && !platesCommand) return null;
  if (clean.length > 2000) return { reply: maxCommand ? MAX_HELP : PLATES_HELP };

  const max =
    /^(?:1rm|maximalkraft)[: ]+([\d.,]+)\s*kg\s*(?:x|×|mit)\s*(\d{1,2})(?:\s*(?:wdh|wiederholungen))?$/i.exec(
      question,
    );
  if (max) {
    const value = oneRepMax(amount(max[1]), Number(max[2]));
    return value === null
      ? { reply: MAX_HELP }
      : {
          reply: `Geschätztes 1RM: ${format(value)} kg. Epley-Schätzung, kein tatsächlich gemessener Bestwert.`,
          visual: {
            type: "metricGrid" as const,
            schemaVersion: 1 as const,
            title: "Maximalkraft",
            items: [
              {
                label: "Geschätztes 1RM",
                value: `${format(value)} kg`,
                detail: "Epley-Schätzung, kein tatsächlich gemessener Bestwert.",
              },
              { label: "Quelle", value: "Alo-Werkzeug" },
            ],
          },
        };
  }

  const plates =
    /^(?:hantelscheiben|scheiben)[: ]+([\d.,]+)\s*kg\s*(?:mit|bei)\s*([\d.,]+)\s*kg\s*(?:stange|langhantel)$/i.exec(
      question,
    );
  if (plates) {
    const result = platesFor(amount(plates[1]), amount(plates[2]));
    if (!result) return { reply: PLATES_HELP };
    const each = result.side.length ? result.side.map(format).join(" + ") + " kg" : "Keine";
    return {
      reply: `Pro Seite: ${each}. Gesamtgewicht: ${format(result.total)} kg.${result.rest ? ` Differenz: ${format(result.rest)} kg.` : ""}`,
      visual: {
        type: "metricGrid" as const,
        schemaVersion: 1 as const,
        title: "Hantelscheiben",
        items: [
          { label: "Pro Seite", value: `${result.side.length} Scheiben` },
          { label: "Gesamtgewicht", value: `${format(result.total)} kg` },
          { label: "Differenz zum Ziel", value: `${format(result.rest)} kg` },
        ],
      },
    };
  }

  return { reply: maxCommand ? MAX_HELP : PLATES_HELP };
}
