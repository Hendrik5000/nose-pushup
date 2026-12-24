import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { duplicateTimetableEntry } from "../src/lib/timetable-duplicate.ts";
import { normalizeTimetableEntry, TIMETABLE_ENTRIES_MAX } from "../src/lib/timetable.ts";

const lesson = normalizeTimetableEntry({
  id: "lesson-1",
  day: 0,
  start: "08:00",
  end: "09:00",
  title: "Mathe",
  room: "A 204",
  teacher: "Frau Beispiel",
})!;
const other = normalizeTimetableEntry({ ...lesson, id: "lesson-2", title: "Englisch", day: 2 })!;

test("copy adds exactly one new ID and preserves the source and unrelated entries", () => {
  const before = [lesson, other];
  const result = duplicateTimetableEntry(before, lesson, { ...lesson, day: 4 });
  assert.ok("entry" in result);
  assert.notEqual(result.entry.id, lesson.id);
  assert.equal(result.entry.teacher, lesson.teacher);
  assert.deepEqual(result.entries, [lesson, other, result.entry]);
  assert.deepEqual(before, [lesson, other]);
});

test("copy rejects unchanged duplicates, existing duplicates, stale or invalid source", () => {
  const before = [lesson, other];
  assert.deepEqual(duplicateTimetableEntry(before, lesson, { ...lesson }), {
    error: "duplicate",
  });
  assert.deepEqual(duplicateTimetableEntry(before, lesson, { ...other }), {
    error: "duplicate",
  });
  assert.deepEqual(duplicateTimetableEntry(before, lesson, { ...lesson, end: "07:00" }), {
    error: "invalid",
  });
  assert.deepEqual(duplicateTimetableEntry([other], lesson, { ...lesson, day: 4 }), {
    error: "changed",
  });
  assert.deepEqual(
    duplicateTimetableEntry([{ ...lesson, teacher: "Extern" }, other], lesson, {
      ...lesson,
      day: 4,
    }),
    { error: "changed" },
  );
  assert.deepEqual(before, [lesson, other]);
});

test("copy respects the full-plan limit without changing other entries", () => {
  const full = [
    lesson,
    ...Array.from({ length: TIMETABLE_ENTRIES_MAX - 1 }, (_, i) => ({
      ...other,
      id: "full-" + i,
      title: "Fach " + i,
    })),
  ];
  assert.deepEqual(duplicateTimetableEntry(full, lesson, { ...lesson, day: 4 }), {
    error: "full",
  });
  assert.equal(full.length, TIMETABLE_ENTRIES_MAX);
});

test("copy mode is explicitly entered and remains a draft until form submission", () => {
  const page = readFileSync(
    new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
    "utf8",
  );
  const editor = page.slice(
    page.indexOf("function TimetableEditor("),
    page.indexOf("function TimetableRow("),
  );
  assert.match(editor, /type="button"[^>]*onClick=\{\(\) => \{\s+setMode\("copy"\)/);
  assert.match(editor, /Als neuen Entwurf übernehmen/);
  assert.match(
    editor,
    /onSubmit=\{\(event\) => \{\s+event.preventDefault\(\);\s+setError\(onSave\(draft, mode\)\)/,
  );
  assert.match(editor, /Neuen Termin speichern/);
  assert.doesNotMatch(editor, /persist\(|duplicateTimetableEntry\(/);
  assert.match(page, /mode === "copy"\s*\? duplicateTimetableEntry\(latest, editing, input\)/);
  assert.match(page, /latest = readTimetableForEdit\(window.localStorage, userId\)/);
  assert.match(page, /if \(!persist\(result.entries\)\)/);
});
