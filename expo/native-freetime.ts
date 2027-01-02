import { freeSpans } from "./school-tools";

export type LocalPlanEntry = {
  id: string;
  title: string;
  kind: "lesson" | "appointment";
  day: string;
  start: string;
  end: string;
  /** Optional weekly lesson series, active beginning on its anchor date. */
  weekly?: true;
};
const dayValid = (s: unknown): s is string => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < "1900-01-01") return false;
  const d = new Date(s + "T12:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const timeValid = (s: unknown): s is string =>
  typeof s === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
export function validPlanEntry(r: unknown): r is LocalPlanEntry {
  if (!r || typeof r !== "object") return false;
  const x = r as LocalPlanEntry;
  return (
    (Object.hasOwn(x, "weekly")
      ? Object.keys(x).length === 7 && x.weekly === true && x.kind === "lesson"
      : Object.keys(x).length === 6) &&
    typeof x.id === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x.id) &&
    typeof x.title === "string" &&
    x.title.trim() === x.title &&
    x.title.length > 0 &&
    x.title.length <= 80 &&
    !Array.from(x.title).some((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127;
    }) &&
    (x.kind === "lesson" || x.kind === "appointment") &&
    dayValid(x.day) &&
    timeValid(x.start) &&
    (x.kind === "lesson" ? timeValid(x.end) && x.end > x.start : x.end === "")
  );
}
export function validPlanRows(rows: unknown): rows is LocalPlanEntry[] {
  return (
    Array.isArray(rows) &&
    rows.length <= 60 &&
    rows.every(validPlanEntry) &&
    new Set(rows.map((r) => r.id)).size === rows.length
  );
}
export function planDay(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
}
export function shiftPlanDay(day: string, delta: number): string | null {
  if (!dayValid(day) || ![-1, 1].includes(delta)) return null;
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + delta);
  const next = planDay(d);
  return dayValid(next) ? next : null;
}
export function nativeFreeTime(
  rows: LocalPlanEntry[],
  day: string,
  now: Date,
  confirmedEmpty = false,
) {
  if (!validPlanRows(rows) || !dayValid(day) || !Number.isFinite(now.getTime()))
    return { rows: [], gaps: [], known: false };
  const weekday = (value: string) => new Date(value + "T12:00:00Z").getUTCDay();
  const targetWeekday = weekday(day);
  const relevant = rows
    .filter(
      (r) =>
        r.day === day || (r.weekly === true && day >= r.day && weekday(r.day) === targetWeekday),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
  const known = relevant.length > 0 || confirmedEmpty;
  const from =
    day === planDay(now) && now.getHours() >= 8
      ? String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0")
      : "08:00";
  const gaps =
    known && from < "21:00"
      ? freeSpans(
          relevant.filter((r) => r.kind === "lesson"),
          relevant.filter((r) => r.kind === "appointment").map((r) => ({ time: r.start })),
          { from },
        )
      : [];
  return { rows: relevant, gaps, known };
}
