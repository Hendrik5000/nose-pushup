/** Grades, free time and learning cards. */
import type { CalendarEntry } from "./alo-calendar";
import type { GradeRow } from "./alo-lists";

export type GradeSystem = "grades" | "points";
export function gradeAverage(rows: readonly Pick<GradeRow, "value" | "weight">[]): number | null {
  const weight = rows.reduce((sum, row) => sum + row.weight, 0);
  return weight ? rows.reduce((sum, row) => sum + row.value * row.weight, 0) / weight : null;
}
/** The next mark that brings the average to `goal`. */
export function neededGrade(
  rows: readonly Pick<GradeRow, "value" | "weight">[],
  goal: number,
  weight: number,
  system: GradeSystem,
): { value: number; state: "possible" | "safe" | "impossible" } {
  const before = rows.reduce((sum, row) => sum + row.weight, 0);
  const sum = rows.reduce((total, row) => total + row.value * row.weight, 0);
  const value = Math.round(((goal * (before + weight) - sum) / weight) * 100) / 100;
  const [best, worst] = system === "grades" ? [1, 6] : [15, 0];
  const good = system === "grades" ? -1 : 1;
  if ((value - best) * good > 0) return { value, state: "impossible" };
  if ((worst - value) * good > 0) return { value, state: "safe" };
  return { value, state: "possible" };
}
/** "2+", "2,5" or "11 Punkte"; null when it is no mark. */
export function parseGrade(input: string, system: GradeSystem): number | null {
  const match = /^(\d{1,2})(?:[.,](\d{1,2}))?([+-])?$/.exec(input.trim());
  if (!match) return null;
  const value = Number(`${match[1]}.${match[2] ?? 0}`);
  if (system === "points")
    return Number.isInteger(value) && value <= 15 && !match[3] ? value : null;
  const exact = value + (match[3] === "+" ? -0.25 : match[3] === "-" ? 0.25 : 0);
  return exact >= 0.75 && exact <= 6 && !(match[2] && match[3]) ? exact : null;
}

export type Span = { start: string; end: string };
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
/** Appointments have no end, so each counts for one hour. */
export function freeSpans(
  lessons: readonly Span[],
  appointments: readonly Pick<CalendarEntry, "time">[],
  options: { from?: string; to?: string; least?: number } = {},
): Span[] {
  const { from = "08:00", to = "21:00", least = 30 } = options;
  const busy = [
    ...lessons.map(({ start, end }) => [minutes(start), minutes(end)]),
    ...appointments.map(({ time }) => [minutes(time), minutes(time) + 60]),
  ].sort((a, b) => a[0] - b[0]);
  const free: Span[] = [];
  let open = minutes(from);
  const close = minutes(to);
  for (const [start, end] of [...busy, [close, close]]) {
    const until = Math.min(start, close);
    if (until - open >= least) free.push({ start: clock(open), end: clock(until) });
    open = Math.max(open, end);
  }
  return free;
}

export type CardDraft = { front: string; back: string };
/** One card for each line like "Begriff: Erklärung". Other lines are counted, not guessed. */
export function parseCards(source: string): { cards: CardDraft[]; skipped: number } {
  const cards: CardDraft[] = [];
  let skipped = 0;
  for (const line of source.split("\n")) {
    const clean = line
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/\*\*/g, "")
      .trim();
    if (!clean) continue;
    const match = /^(.{1,300}?)(?:\t|\s*=\s*|\s+[–—-]\s+|:\s+)(\S.{0,599})$/.exec(clean);
    if (match) cards.push({ front: match[1].trim(), back: match[2].trim() });
    else skipped += 1;
  }
  return { cards: cards.slice(0, 200), skipped };
}
