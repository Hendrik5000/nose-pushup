import {
  isRaceKind,
  raceClock,
  raceParts,
  raceSplits,
  raceSums,
  RACE_PARTS,
  RACES,
} from "./race.ts";

const MAX_SECONDS = 86_400;
const HELP =
  "Bitte 1 bis 16 einzelne Abschnittszeiten in der Reihenfolge Lauf, Station angeben (z. B. Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02). Ganze Sekunden oder Minuten:Sekunden/Stunden:Minuten:Sekunden, insgesamt höchstens 24 Stunden.";

/** Evaluate only durations the person supplied, using the same splits/sums/clock as RaceTool. */
export function evaluateMiraRace(kind: unknown, partSeconds: unknown) {
  if (
    !isRaceKind(kind) ||
    !Array.isArray(partSeconds) ||
    partSeconds.length < 1 ||
    partSeconds.length > RACE_PARTS ||
    !Array.from(partSeconds).every(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_SECONDS,
    )
  )
    throw Error(HELP);
  let sum = 0;
  // RaceTool stores cumulative milliseconds, not the individual durations supplied here.
  const marks = partSeconds.map((seconds: number) => {
    sum += seconds;
    return sum * 1000;
  });
  if (sum > MAX_SECONDS) throw Error(HELP);
  const splits = raceSplits(marks);
  const totals = raceSums(marks);
  const parts = raceParts(kind);
  const rows = splits.map((ms, index) => ({ part: index + 1, label: parts[index], ms }));
  const allPartsSupplied = rows.length === RACE_PARTS;
  const data = {
    kind,
    count: rows.length,
    totalParts: RACE_PARTS,
    allPartsSupplied,
    totalMs: sum * 1000,
    runMs: totals.run,
    runParts: Math.ceil(rows.length / 2),
    stationMs: totals.station,
    stationParts: Math.floor(rows.length / 2),
    rows,
  };
  const output = [
    `Lauf und Kraft · ${RACES[kind].label}`,
    `${data.count} von ${RACE_PARTS} Abschnitte angegeben. ${allPartsSupplied ? "Alle Zeiten angegeben; kein Trainingsnachweis." : "Teil-Auswertung; keine Hochrechnung."}`,
    `Summe der angegebenen Zeiten: ${raceClock(data.totalMs)}.`,
    `Laufen: ${raceClock(data.runMs)}. Stationen: ${data.stationParts ? raceClock(data.stationMs) : "noch keine Zeit angegeben"}.`,
    ...rows.map(({ part, label, ms }) => `${part}. ${label}: ${raceClock(ms)}`),
    "Nur eingegebene Zeiten ausgewertet. Keine Stoppuhr gestartet, nichts gespeichert, keine XP.",
  ].join("\n");
  return { data, output };
}

function durationSeconds(value: string) {
  const clean = value.trim();
  if (/^\d{1,5}(?:\s*s)?$/i.test(clean)) return Number.parseInt(clean, 10);
  const minutes = /^(\d{1,4}):([0-5]\d)$/.exec(clean);
  if (minutes) return Number(minutes[1]) * 60 + Number(minutes[2]);
  const hours = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(clean);
  if (hours) return Number(hours[1]) * 3600 + Number(hours[2]) * 60 + Number(hours[3]);
  return NaN;
}

/** Only an explicit, literal current-message command; no access to recorded race data. */
export function answerMiraRaceCommand(input: string): string | null {
  const source = input.trim();
  const match = /^(?:lauf und kraft|lauf-und-kraft) auswerten(?:\s*:\s*|$)/iu.exec(source);
  if (!match) return null;
  if (source.length > 1000) return HELP;
  // Semicolon also works in composer examples, where "|" is reserved as a caret marker.
  const parts = /^([^|;]+)[|;]([\s\S]*)$/.exec(source.slice(match[0].length));
  if (!parts) return HELP;
  const mode = parts[1].trim().toLocaleLowerCase("de-DE");
  const kind =
    mode === "ohne geräte" || mode === "home"
      ? "home"
      : mode === "mit geräten" || mode === "gym"
        ? "gym"
        : null;
  try {
    return evaluateMiraRace(kind, parts[2].split(/[,;]/).map(durationSeconds)).output;
  } catch {
    return HELP;
  }
}
