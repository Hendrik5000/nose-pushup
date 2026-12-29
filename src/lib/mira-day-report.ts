import { calendarDate, validateCalendarDraft, type CalendarEntry } from "./alo-calendar";
import { taskCompletionAt } from "./alo-task-completion";
import type { AloRecord } from "./alo-store";

export type MiraDayMode = "plan" | "morning" | "evening";
export const MIRA_DAY_LABELS: Record<MiraDayMode, string> = {
  plan: "Tagesplanung",
  morning: "Morgenbericht",
  evening: "Abendbericht",
};
export function parseMiraDayCommand(input: string): MiraDayMode | null {
  const cleaned = input
    .trim()
    .toLocaleLowerCase("de-DE")
    .replace(/[.!?]$/, "")
    .trim();
  if (["tagesplan", "tagesplanung", "plane meinen tag", "daily plan"].includes(cleaned))
    return "plan";
  if (["morgenbericht", "mein morgenbericht", "morning report"].includes(cleaned)) return "morning";
  if (["abendbericht", "mein abendbericht", "evening report"].includes(cleaned)) return "evening";
  return null;
}
export function validateMiraDayDate(date: unknown): date is string {
  return typeof date === "string" && !!validateCalendarDraft({ title: "Tag", date, time: "00:00" });
}

export type DayTask = { id: string; title: string; due: string | null; waiting: boolean };
export function buildMiraDayReport(
  date: string,
  entries: readonly CalendarEntry[] | null,
  tasks: readonly AloRecord[] | null,
) {
  if (!validateMiraDayDate(date)) throw Error("Ungültiges Datum.");
  const usable = tasks?.filter((row) => row.kind === "task" && !row.deleted && !row.conflict) ?? [];
  const toItem = (row: AloRecord): DayTask => ({
    id: row.id,
    title:
      typeof row.body.title === "string" && row.body.title.trim() ? row.body.title : "Ohne Titel",
    due: validateMiraDayDate(row.body.due) ? row.body.due : null,
    waiting: validateMiraDayDate(row.body.waitUntil) && row.body.waitUntil > date,
  });
  const open = usable.filter((row) => !row.body.done).map(toItem);
  const due = open
    .filter((row) => row.due !== null && row.due <= date)
    .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  const completed = usable
    .filter((row) => {
      const at = taskCompletionAt(row.body);
      return at !== null && calendarDate(new Date(at)) === date;
    })
    .map(toItem);
  return {
    date,
    calendarAvailable: entries !== null,
    tasksAvailable: tasks !== null,
    entries:
      entries
        ?.filter((entry) => entry.date === date)
        .slice()
        .sort((a, b) => a.time.localeCompare(b.time)) ?? [],
    due,
    undated: open.filter((row) => row.due === null),
    completed,
    unknownCompletion: usable.filter((row) => row.body.done && !taskCompletionAt(row.body)).length,
    conflicting:
      tasks?.filter((row) => row.kind === "task" && !row.deleted && row.conflict).length ?? 0,
  };
}
