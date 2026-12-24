import {
  addTimetableEntry,
  findDuplicateTimetableEntry,
  TIMETABLE_ENTRIES_MAX,
  type TimetableEntry,
} from "@/lib/timetable";

/** Create a second weekly entry only from a deliberately saved, valid copy draft. */
export function duplicateTimetableEntry(
  entries: TimetableEntry[],
  expected: TimetableEntry,
  draft: Omit<TimetableEntry, "id">,
):
  | { entries: TimetableEntry[]; entry: TimetableEntry }
  | { error: "changed" | "invalid" | "duplicate" | "full" } {
  const existing = entries.find((entry) => entry.id === expected.id);
  if (!existing || JSON.stringify(existing) !== JSON.stringify(expected))
    return { error: "changed" };
  if (entries.length >= TIMETABLE_ENTRIES_MAX) return { error: "full" };
  const result = addTimetableEntry(entries, {
    day: draft.day,
    title: draft.title,
    room: draft.room,
    teacher: draft.teacher,
    start: draft.start,
    end: draft.end,
  });
  if (!result.entry) return { error: "invalid" };
  if (findDuplicateTimetableEntry(entries, result.entry)) return { error: "duplicate" };
  if (result.entries.length !== entries.length + 1) return { error: "invalid" };
  return { entries: result.entries, entry: result.entry };
}
