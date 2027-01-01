import { spotlightAnswer } from "./spotlight-answer";
import { oneRepMax, loadsFor, platesFor, WARMUPS, type WarmupId } from "./training-tools";
import { ingredients, scoreboard } from "./studio";
import { gradeAverage, neededGrade, freeSpans, parseCards, type GradeSystem } from "./school-tools";
import { daysUntil } from "./countdown";
import { byAisle } from "./shopping";
import { isStudioTextOperation, runStudioTextOperation, MIRA_TEXT_LIMIT } from "./studio-text";
import { evaluateMiraRace } from "./mira-race-operation";

export const MIRA_PURE_OPERATIONS = [
  { id: "calculate", title: "Rechner und Einheiten", arguments: "{expression: string}" },
  { id: "max_strength", title: "Maximalkraft", arguments: "{kg: number, reps: number}" },
  { id: "loads", title: "Geschätzte Satzgewichte", arguments: "{kg: number, reps: number}" },
  { id: "plates", title: "Hantelscheiben", arguments: "{target: number, bar: number}" },
  {
    id: "warmup",
    title: "Aufwärmen",
    arguments: "{exercise: pushup|squat|situp|plank|burpee|weights}",
  },
  {
    id: "grade_average",
    title: "Notendurchschnitt",
    arguments: "{system: grades|points, values: number[], weights: number[]}",
  },
  {
    id: "needed_grade",
    title: "Benötigte Note",
    arguments:
      "{system: grades|points, values: number[], weights: number[], goal: number, weight: number}",
  },
  {
    id: "race_splits",
    title: "Lauf und Kraft: angegebene Abschnittszeiten auswerten",
    arguments:
      "{kind: home|gym, partSeconds: integer[] (1–16 positive Sekundenwerte, Summe <= 86400, Lauf/Station im Wechsel)}",
  },
  { id: "countdown", title: "Countdown", arguments: "{date: YYYY-MM-DD, today: YYYY-MM-DD}" },
  {
    id: "recipe_scale",
    title: "Kochbuch-Portionen",
    arguments: "{raw: string, from: number, to: number}",
  },
  {
    id: "scoreboard",
    title: "Spielabend-Punktetafel",
    arguments: "{names: string[], rounds: number[][]}",
  },
  { id: "shopping_aisles", title: "Einkaufsliste sortieren", arguments: "{items: string[]}" },
  { id: "flashcards", title: "Lernkarten aus Text", arguments: "{text: string}" },
  {
    id: "text_format",
    title: "Zwischenablage: Text formatieren und zählen",
    arguments: "{mode: whitespace|deduplicate_lines|uppercase|lowercase|count, text: string}",
  },
  {
    id: "free_spans",
    title: "Freie Zeit",
    arguments: "{lessons: [{start: HH:MM, end: HH:MM}], appointments: [{time: HH:MM}]}",
  },
] as const;
export type MiraPureOperationId = (typeof MIRA_PURE_OPERATIONS)[number]["id"];
export type MiraPureResult = { operation: MiraPureOperationId; output: string; data: unknown };

const object = (input: unknown): input is Record<string, unknown> =>
  !!input && typeof input === "object" && !Array.isArray(input);
const exact = (input: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(input).length === keys.length && keys.every((key) => Object.hasOwn(input, key));
const finite = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
const date = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};
const clock = (value: unknown): value is string =>
  typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const format = (value: number) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const bad = () => {
  throw Error("Ungültige Eingaben für dieses Werkzeug.");
};
function grades(args: Record<string, unknown>) {
  const system = args.system;
  if (system !== "grades" && system !== "points") return bad();
  const values = args.values,
    weights = args.weights;
  if (
    !Array.isArray(values) ||
    !Array.isArray(weights) ||
    !values.length ||
    values.length > 100 ||
    values.length !== weights.length ||
    !values.every((v) =>
      system === "grades" ? finite(v, 0.75, 6) : finite(v, 0, 15) && Number.isInteger(v),
    ) ||
    !weights.every((v) => finite(v, 0.5, 10))
  )
    return bad();
  return {
    system: system as GradeSystem,
    rows: values.map((value, i) => ({ value, weight: weights[i] })),
  };
}

/** Actual, bounded calculations using the same functions as the public Alo tools. No writes or reads of account data. */
export function runMiraPureOperation(code: unknown, raw: unknown): MiraPureResult {
  const operation = MIRA_PURE_OPERATIONS.find((one) => one.id === code)?.id;
  if (!operation || !object(raw)) return bad();
  const args = raw;
  const result = (output: string, data: unknown): MiraPureResult => ({
    operation,
    output,
    data,
  });
  switch (operation) {
    case "calculate": {
      if (!exact(args, ["expression"]) || !text(args.expression, 120)) return bad();
      const answer = spotlightAnswer(args.expression);
      if (!answer) return bad();
      return result(`${answer.text}${answer.approximate ? " (gerundet)" : ""}`, answer);
    }
    case "max_strength":
    case "loads": {
      if (!exact(args, ["kg", "reps"]) || !finite(args.kg, 0.5, 1000) || !finite(args.reps, 1, 12))
        return bad();
      const max = oneRepMax(args.kg, args.reps);
      if (max === null) return bad();
      if (operation === "max_strength")
        return result(`${format(max)} kg geschätztes 1RM nach Epley (kein gemessener Bestwert).`, {
          estimatedKg: max,
        });
      const loads = loadsFor(max);
      return result(
        loads.map((one) => `${one.reps} Wdh.: ${format(one.kg)} kg geschätzt`).join("\n"),
        loads,
      );
    }
    case "plates": {
      if (
        !exact(args, ["target", "bar"]) ||
        !finite(args.target, 0, 1000) ||
        !finite(args.bar, 0, 1000)
      )
        return bad();
      const value = platesFor(args.target, args.bar);
      if (!value) return bad();
      return result(
        `Je Seite: ${value.side.map(format).join(" + ") || "keine Scheiben"} kg. Gesamt ${format(value.total)} kg, Differenz ${format(value.rest)} kg.`,
        value,
      );
    }
    case "warmup": {
      if (
        !exact(args, ["exercise"]) ||
        typeof args.exercise !== "string" ||
        !Object.hasOwn(WARMUPS, args.exercise)
      )
        return bad();
      const plan = WARMUPS[args.exercise as WarmupId];
      return result(
        plan.moves.map((move) => `${move.name} · ${move.seconds} s: ${move.how}`).join("\n"),
        plan,
      );
    }
    case "grade_average": {
      if (!exact(args, ["system", "values", "weights"])) return bad();
      const { rows } = grades(args);
      const average = gradeAverage(rows);
      if (average === null) return bad();
      return result(`Gewichteter Durchschnitt: ${format(average)}.`, { average });
    }
    case "needed_grade": {
      if (!exact(args, ["system", "values", "weights", "goal", "weight"])) return bad();
      const { rows, system } = grades(args);
      if (
        !finite(args.goal, system === "grades" ? 0.75 : 0, system === "grades" ? 6 : 15) ||
        !finite(args.weight, 0.5, 10)
      )
        return bad();
      const needed = neededGrade(rows, args.goal, args.weight, system);
      const status =
        needed.state === "possible"
          ? "erreichbar"
          : needed.state === "impossible"
            ? "nicht erreichbar"
            : "bereits sicher";
      return result(`Benötigter Wert: ${format(needed.value)} (${status}).`, needed);
    }
    case "race_splits": {
      if (!exact(args, ["kind", "partSeconds"])) return bad();
      const value = evaluateMiraRace(args.kind, args.partSeconds);
      return result(value.output, value.data);
    }
    case "countdown": {
      if (!exact(args, ["date", "today"]) || !date(args.date) || !date(args.today)) return bad();
      const days = daysUntil(args.date, args.today);
      return result(
        days === 0 ? "Heute." : days > 0 ? `Noch ${days} Tage.` : `Vor ${-days} Tagen.`,
        { days },
      );
    }
    case "recipe_scale": {
      if (
        !exact(args, ["raw", "from", "to"]) ||
        !text(args.raw, 3000) ||
        !finite(args.from, 1, 100) ||
        !finite(args.to, 1, 100)
      )
        return bad();
      const lines = args.raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length > 20 || lines.some((line) => line.length > 120)) return bad();
      const value = ingredients(args.raw, args.from, args.to);
      return result(
        value.join("\n") +
          "\nNur führende Dezimalzahlen wurden umgerechnet; andere Angaben bleiben unverändert.",
        value,
      );
    }
    case "scoreboard": {
      const names = args.names;
      const rounds = args.rounds;
      if (
        !exact(args, ["names", "rounds"]) ||
        !Array.isArray(names) ||
        !Array.isArray(rounds) ||
        names.length < 2 ||
        names.length > 12 ||
        rounds.length > 100 ||
        !names.every((name) => text(name, 40)) ||
        !rounds.every(
          (round) =>
            Array.isArray(round) &&
            round.length === names.length &&
            round.every((n) => finite(n, -99999, 99999) && Number.isInteger(n)),
        )
      )
        return bad();
      const totals = scoreboard(names, rounds);
      return result(
        totals.map(({ name, total }) => `${name}: ${total}`).join("\n") +
          "\nKeine XP oder Ranglistenänderung.",
        totals,
      );
    }
    case "shopping_aisles": {
      if (
        !exact(args, ["items"]) ||
        !Array.isArray(args.items) ||
        !args.items.length ||
        args.items.length > 30 ||
        !args.items.every((item) => text(item, 80))
      )
        return bad();
      const sorted = byAisle(args.items.map((name) => ({ name })));
      return result(
        sorted
          .map(([aisle, rows]) => `${aisle}: ${rows.map((row) => row.name).join(", ")}`)
          .join("\n"),
        sorted,
      );
    }
    case "flashcards": {
      if (!exact(args, ["text"]) || !text(args.text, 5000)) return bad();
      if (args.text.split("\n").filter((line) => line.trim()).length > 200) return bad();
      const parsed = parseCards(args.text);
      return result(
        parsed.cards.map(({ front, back }) => `${front}: ${back}`).join("\n") +
          (parsed.skipped ? `\n${parsed.skipped} Zeilen nicht eindeutig.` : ""),
        parsed,
      );
    }
    case "text_format": {
      if (
        !exact(args, ["mode", "text"]) ||
        !isStudioTextOperation(args.mode) ||
        !text(args.text, MIRA_TEXT_LIMIT)
      )
        return bad();
      const value = runStudioTextOperation(args.mode, args.text);
      return result(value.output, value.data);
    }
    case "free_spans": {
      if (
        !exact(args, ["lessons", "appointments"]) ||
        !Array.isArray(args.lessons) ||
        !Array.isArray(args.appointments) ||
        args.lessons.length > 40 ||
        args.appointments.length > 40 ||
        !args.lessons.every(
          (span) =>
            object(span) &&
            exact(span, ["start", "end"]) &&
            clock(span.start) &&
            clock(span.end) &&
            span.end > span.start,
        ) ||
        !args.appointments.every(
          (entry) => object(entry) && exact(entry, ["time"]) && clock(entry.time),
        )
      )
        return bad();
      const spans = freeSpans(args.lessons, args.appointments);
      return result(
        (spans.map(({ start, end }) => `${start} – ${end}`).join("\n") ||
          "Keine freien Zeitfenster von mindestens 30 Minuten.") +
          "\nAnnahme: Tagesfenster 08:00–21:00, Termine je 60 Minuten, Lücken ab 30 Minuten.",
        spans,
      );
    }
  }
}
