import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export const ALO_CALENDAR_CHANGED = "alo-calendar-changed";
export type CalendarDraft = { title: string; date: string; time: string };
export type CalendarEntry = CalendarDraft & { id: string };
export const calendarKey = (userId: string) => scopedStorageKey("alo-personal-calendar-v1", userId);

export function calendarDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function validateCalendarDraft(value: unknown): CalendarDraft | null {
  if (!value || typeof value !== "object") return null;
  const { title, date, time } = value as Partial<CalendarDraft>;
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 100 ||
    /[<>\u0000-\u001f\u007f]/.test(title) ||
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof time !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return null;
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  return { title: title.trim(), date, time };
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
