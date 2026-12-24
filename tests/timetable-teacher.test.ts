import assert from "node:assert/strict";
import test from "node:test";
import {
  addTimetableEntry,
  describeTimetableEntry,
  findDuplicateTimetableEntry,
  loadTimetable,
  normalizeTimetableEntry,
  saveTimetable,
  TIMETABLE_ENTRIES_MAX,
  TIMETABLE_TEACHER_MAX,
} from "../src/lib/timetable.ts";

const lesson = {
  id: "lesson-1",
  day: 0,
  start: "08:00",
  end: "09:00",
  title: "Mathe",
  room: "A 204",
};

test("old records and missing, blank or invalid optional teachers never gain a fabricated name", () => {
  for (const teacher of [undefined, null, 123, {}, "   "]) {
    const entry = normalizeTimetableEntry({ ...lesson, teacher })!;
    assert.equal(entry.teacher, undefined);
    assert.deepEqual(entry, lesson);
    assert.doesNotMatch(describeTimetableEntry(entry), /Lehrkraft/);
  }
  assert.equal(
    normalizeTimetableEntry({ ...lesson, teacher: "x".repeat(90) })!.teacher!.length,
    TIMETABLE_TEACHER_MAX,
  );
});

test("optional teacher survives local storage reload and account separation", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const entry = normalizeTimetableEntry({ ...lesson, teacher: "  Frau   Beispiel  " })!;
  assert.equal(entry.teacher, "Frau Beispiel");
  assert.match(describeTimetableEntry(entry), /Lehrkraft: Frau Beispiel/);
  saveTimetable(storage, "account-a", [entry]);
  saveTimetable(storage, "account-b", [lesson]);
  assert.deepEqual(loadTimetable(storage, "account-a"), [entry]);
  assert.deepEqual(loadTimetable(storage, "account-b"), [lesson]);
});

test("teacher is metadata, not a way to bypass duplicate schedules or the 60-entry limit", () => {
  const a = normalizeTimetableEntry({ ...lesson, teacher: "A" })!;
  const changedTeacher = { ...lesson, teacher: "B" };
  assert.equal(findDuplicateTimetableEntry([a], changedTeacher), a);
  const full = Array.from({ length: TIMETABLE_ENTRIES_MAX }, (_, i) => ({ ...a, id: "full-" + i }));
  const outcome = addTimetableEntry(full, { ...lesson, id: "new-1", teacher: "B" });
  assert.equal(outcome.entry, null);
  assert.equal(outcome.entries, full);
});
