import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export const ALO_CALENDAR_CHANGED = "alo-calendar-changed";
export const CALENDAR_CATEGORIES = ["appointment", "training", "free-time", "task"] as const;
export type CalendarCategory = (typeof CALENDAR_CATEGORIES)[number];
export type CalendarDraft = {
  title: string;
  date: string;
  time: string;
  category?: CalendarCategory;
};
export type CalendarEntry = CalendarDraft & { id: string };
export const calendarKey = (userId: string) => scopedStorageKey("alo-personal-calendar-v1", userId);

export function calendarDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function validateCalendarDraft(value: unknown): CalendarDraft | null {
  if (!value || typeof value !== "object") return null;
  const { title, date, time, category } = value as Partial<CalendarDraft>;
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 100 ||
    [...title].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
    /[<>]/.test(title) ||
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof time !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return null;
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  if (category !== undefined && !CALENDAR_CATEGORIES.includes(category)) return null;
  return { title: title.trim(), date, time, ...(category ? { category } : {}) };
}
function requireOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt. Bitte erneut öffnen.");
}
export function readCalendar(userId: string, epoch = getAloOwnerEpoch()): CalendarEntry[] {
  requireOwner(userId, epoch);
  const raw: unknown = JSON.parse(window.localStorage.getItem(calendarKey(userId)) ?? "[]");
  if (
    !Array.isArray(raw) ||
    !raw.every(
      (entry) =>
        validateCalendarDraft(entry) && typeof entry.id === "string" && entry.id.length > 0,
    ) ||
    new Set(raw.map((entry) => entry.id)).size !== raw.length
  )
    throw Error("Kalenderdaten konnten nicht gelesen werden.");
  return (raw as CalendarEntry[])
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
export function saveCalendarEntry(
  userId: string,
  epoch: number,
  draft: CalendarDraft,
  id?: string,
): CalendarEntry {
  requireOwner(userId, epoch);
  const valid = validateCalendarDraft(draft);
  if (!valid) throw Error("Bitte Titel, Datum und Uhrzeit prüfen.");
  const entries = readCalendar(userId, epoch);
  if (id && !entries.some((entry) => entry.id === id))
    throw Error("Termin wurde bereits entfernt.");
  const same = entries.find(
    (entry) =>
      entry.title === valid.title &&
      entry.date === valid.date &&
      entry.time === valid.time &&
      (entry.category ?? "appointment") === (valid.category ?? "appointment") &&
      entry.id !== id,
  );
  if (same) {
    if (id) throw Error("Dieser Termin existiert bereits.");
    return same;
  }
  if (!id && entries.length >= 1000) throw Error("Kalender ist voll.");
  const entry = { ...valid, id: id ?? crypto.randomUUID() };
  window.localStorage.setItem(
    calendarKey(userId),
    JSON.stringify([...entries.filter((item) => item.id !== entry.id), entry]),
  );
  window.dispatchEvent(new Event(ALO_CALENDAR_CHANGED));
  return entry;
}
export function deleteCalendarEntry(userId: string, epoch: number, id: string) {
  requireOwner(userId, epoch);
  const entries = readCalendar(userId, epoch);
  if (!entries.some((entry) => entry.id === id)) return;
  window.localStorage.setItem(
    calendarKey(userId),
    JSON.stringify(entries.filter((entry) => entry.id !== id)),
  );
  window.dispatchEvent(new Event(ALO_CALENDAR_CHANGED));
}
export function parseCalendarCommand(input: string): CalendarDraft | null {
  const match = input
    .trim()
    .match(
      /^(?:(?:bitte )?(?:erstelle|speichere) (?:einen )?termin|termin|(?:please )?create (?:an )?event|event): *([^\n]+?) +(\d{4}-\d{2}-\d{2}) +(\d{2}:\d{2})$/i,
    );
  return match ? validateCalendarDraft({ title: match[1], date: match[2], time: match[3] }) : null;
}
export function isCalendarCommand(input: string) {
  return /^(?:(?:bitte )?(?:erstelle|speichere) (?:einen )?termin|termin|(?:please )?create (?:an )?event|event):/i.test(
    input.trim(),
  );
}

export function calendarWeekDates(date: string): string[] {
  const valid = validateCalendarDraft({ title: "Tag", date, time: "00:00" });
  if (!valid) return [];
  const [year, month, day] = date.split("-").map(Number);
  const local = new Date(year, month - 1, day, 12);
  const mondayOffset = (local.getDay() + 6) % 7;
  local.setDate(local.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const next = new Date(local);
    next.setDate(next.getDate() + i);
    return calendarDate(next);
  });
}

export function calendarWeekSummary(
  date: string,
  entries: readonly CalendarEntry[],
  tasks: readonly { body: Record<string, unknown>; kind: string; deleted: boolean }[],
) {
  return calendarWeekDates(date).map((day) => ({
    date: day,
    appointments: entries.filter(
      (e) => e.date === day && (e.category ?? "appointment") === "appointment",
    ).length,
    training: entries.filter((e) => e.date === day && e.category === "training").length,
    freeTime: entries.filter((e) => e.date === day && e.category === "free-time").length,
    plannedTasks: entries.filter((e) => e.date === day && e.category === "task").length,
    dueTasks: tasks.filter(
      (t) => t.kind === "task" && !t.deleted && !t.body.done && t.body.due === day,
    ).length,
  }));
}

export function upcomingCalendarEntries(entries: CalendarEntry[], now: Date) {
  const day = calendarDate(now);
  const time =
    String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  return entries.filter((entry) => entry.date === day && entry.time >= time);
}
