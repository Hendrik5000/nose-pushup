import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { searchTimetableTitles } from "../src/lib/timetable-search.ts";
import type { TimetableEntry } from "../src/lib/timetable.ts";

const lesson: TimetableEntry = {
  id: "lesson-1",
  day: 2,
  start: "08:00",
  end: "09:00",
  title: "Französisch Kurs",
  room: "A 204",
};
const earlier = { ...lesson, id: "lesson-2", day: 0 };
const other = { ...lesson, id: "lesson-3", title: "Mathe", teacher: "Französisch" };

test("search folds case, accents and spaces and sorts matches by weekday and time", () => {
  const before = [lesson, other, earlier];
  assert.deepEqual(searchTimetableTitles(before, "  KURS   franzosisch "), [earlier, lesson]);
  assert.deepEqual(before, [lesson, other, earlier]);
  assert.deepEqual(searchTimetableTitles(before, "MATHE"), [other]);
});

test("search returns no results for empty query, unknown title or room/teacher only", () => {
  assert.deepEqual(searchTimetableTitles([lesson, other], " "), []);
  assert.deepEqual(searchTimetableTitles([lesson, other], "Bio"), []);
  assert.deepEqual(searchTimetableTitles([lesson, other], "A 204"), []);
  assert.deepEqual(searchTimetableTitles([other], "Französisch"), []);
  assert.equal(searchTimetableTitles([{ ...lesson, title: "Straße" }], "STRASSE").length, 1);
});

test("search is a compact disclosure with an explicit bounded list and read-only navigation", () => {
  const page = readFileSync(
    new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
    "utf8",
  );
  const search = page.slice(
    page.indexOf("<details ref={searchDetails}"),
    page.indexOf('aria-label="Ausgewählter Wochentag"'),
  );
  assert.match(search, /<summary[^>]*>Termin suchen<\/summary>/);
  assert.match(search, /type="search"/);
  assert.match(search, /searchResults.slice\(0, 8\)/);
  assert.match(search, /setSelectedViewDay\(entry.day === today \? null : entry.day\)/);
  assert.match(search, /setFocusSearchId\(entry.id\)/);
  assert.match(search, /disabled=\{editing !== null\}/);
  assert.doesNotMatch(search, /persist\(|setEditing\(|saveTimetable\(/);
  assert.equal((page.match(/data-timetable-entry=\{entry.id\}/g) ?? []).length, 2);
  assert.match(page, /row\?\.focus\(\)/);
});
