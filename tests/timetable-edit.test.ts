import assert from "node:assert/strict";
import test from "node:test";
import {
  editTimetableEntry,
  readTimetableForEdit,
  normalizeTimetableEntry,
  TIMETABLE_ENTRIES_MAX,
} from "../src/lib/timetable.ts";

const lesson = normalizeTimetableEntry({
  id: "lesson-1",
  day: 0,
  start: "08:00",
  end: "09:00",
  title: "Mathe",
  room: "A 204",
})!;
const other = normalizeTimetableEntry({ ...lesson, id: "lesson-2", title: "Englisch", day: 2 })!;

test("edit retains ID and all unrelated entries while changing day and teacher", () => {
  const before = [lesson, other];
  const result = editTimetableEntry(before, lesson, {
    ...lesson,
    title: "Physik",
    day: 4,
    teacher: "Frau Beispiel",
  });
  assert.ok("entry" in result);
  assert.equal(result.entry.id, lesson.id);
  assert.equal(result.entry.teacher, "Frau Beispiel");
  assert.deepEqual(result.entries, [other, result.entry]);
  assert.deepEqual(before, [lesson, other]);
});

test("edit rejects invalid, duplicate, deleted or changed entries without creating anything", () => {
  assert.deepEqual(editTimetableEntry([lesson, other], lesson, { ...other }), {
    error: "duplicate",
  });
  assert.deepEqual(editTimetableEntry([lesson, other], lesson, { ...lesson, end: "07:00" }), {
    error: "invalid",
  });
  assert.deepEqual(editTimetableEntry([other], lesson, { ...lesson, title: "New" }), {
    error: "changed",
  });
  assert.deepEqual(
    editTimetableEntry([{ ...lesson, teacher: "Extern" }, other], lesson, {
      ...lesson,
      title: "New",
    }),
    { error: "changed" },
  );
});

test("existing lesson can be edited in a full plan", () => {
  const full = [
    lesson,
    ...Array.from({ length: TIMETABLE_ENTRIES_MAX - 1 }, (_, i) => ({
      ...other,
      id: "full-" + i,
      title: "Fach " + i,
    })),
  ];
  const result = editTimetableEntry(full, lesson, { ...lesson, teacher: "B" });
  assert.ok("entry" in result);
  assert.equal(result.entries.length, TIMETABLE_ENTRIES_MAX);
  assert.equal(result.entry.teacher, "B");
});

test("strict edit read does not confuse corrupted or unavailable storage with an empty plan", () => {
  assert.deepEqual(readTimetableForEdit({ getItem: () => null }, "account-a"), []);
  assert.throws(() => readTimetableForEdit({ getItem: () => "{" }, "account-a"));
  assert.throws(() => readTimetableForEdit({ getItem: () => "{}" }, "account-a"));
  assert.throws(() =>
    readTimetableForEdit(
      {
        getItem: () => {
          throw Error("offline");
        },
      },
      "account-a",
    ),
  );
  assert.deepEqual(readTimetableForEdit({ getItem: () => JSON.stringify([lesson]) }, "account-a"), [
    lesson,
  ]);
});
