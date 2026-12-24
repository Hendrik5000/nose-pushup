import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { timetableEntriesForDay, type TimetableEntry } from "../src/lib/timetable.ts";

const lesson = (id: string, day: number, start: string, end: string): TimetableEntry => ({
  id,
  day,
  start,
  end,
  title: id,
  room: "",
});

test("selected timetable day never includes another day and is sorted without mutating storage", () => {
  const entries = [
    lesson("later", 3, "11:00", "12:00"),
    lesson("other", 1, "08:00", "09:00"),
    lesson("first", 3, "08:00", "09:00"),
    lesson("overlap", 3, "08:00", "10:00"),
  ];
  const original = JSON.stringify(entries);
  assert.deepEqual(
    timetableEntriesForDay(entries, 3).map((entry) => entry.id),
    ["first", "overlap", "later"],
  );
  assert.deepEqual(timetableEntriesForDay(entries, 0), []);
  assert.deepEqual(timetableEntriesForDay(entries, 8), []);
  assert.equal(JSON.stringify(entries), original);
});

test("day navigation remains separate from the form and keeps today, selected day and empty day distinct", () => {
  const card = readFileSync(
    new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(card, /key=\{userId\}/);
  assert.match(card, /const viewDay = selectedViewDay \?\? today/);
  assert.match(card, /const day = getTimetableFormDay\(selectedDay, today\)/);
  assert.match(card, /aria-pressed=\{index === viewDay\}/);
  assert.match(card, /aria-current=\{index === todayIdx \? "date" : undefined\}/);
  assert.match(card, /timetableEntriesForDay\(entries, viewDay\)/);
  assert.match(card, /dayEntries.length === 0/);
  assert.match(card, /Wochenstatistik/);
  assert.match(card, /<summary[^>]*>Termin eintragen<\/summary>/);
  assert.match(card, /if \(persist\(next\)\)/);
});
