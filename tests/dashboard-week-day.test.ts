import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  filterUpcomingTimetableSlotsByDay,
  formatDayKey,
  parseTimetableEntries,
  upcomingTimetableSlots,
  upcomingTimetableWeekCounts,
} from "../src/lib/timetable";

test("Wochenblick filtert echte Kalendertage über den Jahreswechsel", () => {
  const now = new Date(2026, 11, 31, 12);
  const entries = parseTimetableEntries([
    { id: "past", day: 3, start: "09:00", end: "10:00", title: "Vorbei" },
    { id: "today", day: 3, start: "13:00", end: "14:00", title: "Heute" },
    { id: "next", day: 4, start: "08:00", end: "09:00", title: "Morgen" },
  ]);
  const slots = upcomingTimetableSlots(entries, now);
  const days = upcomingTimetableWeekCounts(slots, now);
  const dayCounts = days.map(({ count }) => count);
  assert.deepEqual(dayCounts, [1, 1, 0, 0, 0, 0, 0]);
  const next = filterUpcomingTimetableSlotsByDay(slots, formatDayKey(days[1]!.date));
  assert.deepEqual(
    next.map(({ entry }) => entry.id),
    ["next"],
  );
  assert.deepEqual(filterUpcomingTimetableSlotsByDay(slots, "2027-01-02"), []);
  assert.deepEqual(filterUpcomingTimetableSlotsByDay(slots, null), slots);
  assert.equal(slots.length, 2);
});

test("Wochenblick behält Auswahl, Zähler und Aufklappen getrennt", () => {
  const source = readFileSync("src/components/DashboardWeekCard.tsx", "utf8");
  assert.match(source, /aria-pressed=\{dayKey === key\}/);
  assert.match(source, /aria-current=\{key === today/);
  assert.match(source, /scopedSlots\.slice\(0, MAX_VISIBLE\)/);
  assert.match(source, /setSelectedDay\(day\);\s*setShowAll\(false\)/);
  assert.match(source, /<AccountWeekCard key=\{userId\}/);
  assert.match(source, /weekEventCount > 0 \|\| dayKey !== null/);
  assert.match(source, /upcomingCount: slots\.length/);
  assert.match(source, /"angezeigt"/);
});
