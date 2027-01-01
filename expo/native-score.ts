import { scoreboard } from "./studio-score";

export type LocalScore = {
  id: string;
  created: string;
  names: string[];
  rounds: number[][];
};
export const MAX_SCORE_GAMES = 10;
export const MAX_SCORE_ROUNDS = 40;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function validName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() === value &&
    !!value &&
    value.length <= 40 &&
    !Array.from(value).some((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127;
    })
  );
}
function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
export function validScores(value: unknown): value is LocalScore[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_SCORE_GAMES &&
    value.every((row) => {
      if (
        !row ||
        typeof row !== "object" ||
        Object.keys(row).length !== 4 ||
        typeof row.id !== "string" ||
        !uuid.test(row.id) ||
        !validDate(row.created) ||
        !Array.isArray(row.names) ||
        !row.names.every(validName) ||
        !Array.isArray(row.rounds) ||
        row.rounds.length > MAX_SCORE_ROUNDS ||
        !row.rounds.every((round: unknown) => Array.isArray(round))
      )
        return false;
      try {
        scoreboard(row.names, row.rounds);
        return true;
      } catch {
        return false;
      }
    }) &&
    new Set(value.map((row) => row.id)).size === value.length
  );
}
export function createScore(id: string, created: string, raw: string): LocalScore {
  if (raw.length > 510) throw Error("Maximal 12 Namen mit je 40 Zeichen.");
  const names = raw
    .split("\n")
    .map((n) => n.trim())
    .filter(Boolean);
  scoreboard(names, []);
  const game = { id, created, names, rounds: [] };
  if (!validScores([game])) throw Error("Ungültige Namen.");
  return game;
}
export function parseScorePoints(raw: string[]): number[] | null {
  if (!raw.every((x) => /^[+-]?\d{1,5}$/.test(x.trim()))) return null;
  const values = raw.map((x) => Number(x.trim()));
  return values.every((n) => Number.isInteger(n) && Math.abs(n) <= 99999) ? values : null;
}
export function editScore(rows: LocalScore[], expected: LocalScore, next: LocalScore | null) {
  const index = rows.findIndex((r) => r.id === expected.id);
  if (index < 0 || JSON.stringify(rows[index]) !== JSON.stringify(expected))
    throw Error("Die Partie wurde inzwischen geändert. Öffne sie erneut.");
  if (next === null) return rows.filter((r) => r.id !== expected.id);
  if (next.id !== expected.id || !validScores([next])) throw Error("Ungültige Runde.");
  return rows.map((r, i) => (i === index ? next : r));
}
export function scoreTitle(game: LocalScore) {
  return (
    "Spielabend · " +
    new Date(game.created).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })
  );
}
