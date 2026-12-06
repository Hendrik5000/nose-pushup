import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  countEntriesPerDay,
  getTimetableFormDay,
  parseTimetableEntries,
  timetableDayIndex,
} from "../src/lib/timetable";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.281: countEntriesPerDay zählt echt je Wochentag — Index 0 = Montag", () => {
  const entries = parseTimetableEntries([
    { id: "tt-mo-1", day: 0, start: "08:00", end: "09:00", title: "Montag 1" },
    { id: "tt-mo-2", day: 0, start: "10:00", end: "11:00", title: "Montag 2" },
    { id: "tt-mi-1", day: 2, start: "12:00", end: "13:00", title: "Mittwoch" },
    { id: "tt-so-1", day: 6, start: "09:00", end: "10:00", title: "Sonntag" },
  ]);
  assert.deepEqual([...countEntriesPerDay(entries)], [2, 0, 1, 0, 0, 0, 1]);
  assert.deepEqual([...countEntriesPerDay([])], [0, 0, 0, 0, 0, 0, 0]);
});

test("Stundenplan wechselt bei Mitternacht zum nächsten lokalen Wochentag", () => {
  const beforeMidnight = new Date(2026, 11, 5, 23, 59, 59);
  const afterMidnight = new Date(2026, 11, 6, 0, 0, 1);
  assert.equal(timetableDayIndex(beforeMidnight), 5);
  assert.equal(timetableDayIndex(afterMidnight), 6);

  const timetableCard = read("src/components/DashboardTimetableCard.tsx");
  assert.match(timetableCard, /const today = timetableDayIndex\(now\)/);
  assert.match(timetableCard, /setInterval\(\(\) => setNow\(new Date\(\)\), 30_000\)/);
});

test("Stundenplan-Formular folgt bis zur manuellen Wahl dem aktuellen lokalen Tag", () => {
  const beforeMidnight = new Date(2026, 11, 5, 23, 59, 59);
  const afterMidnight = new Date(2026, 11, 6, 0, 0, 1);
  const todayBefore = timetableDayIndex(beforeMidnight);
  const todayAfter = timetableDayIndex(afterMidnight);
  assert.equal(getTimetableFormDay(null, todayBefore), 5);
  assert.equal(getTimetableFormDay(null, todayAfter), 6);
  assert.equal(getTimetableFormDay(2, todayAfter), 2);

  const timetableCard = read("src/components/DashboardTimetableCard.tsx");
  assert.match(
    timetableCard,
    /const \[selectedDay, setSelectedDay\] = useState<number \| null>\(null\)/,
  );
  assert.match(timetableCard, /const day = getTimetableFormDay\(selectedDay, today\)/);
  assert.match(
    timetableCard,
    /onChange=\{\(event\) => setSelectedDay\(Number\(event\.target\.value\)\)\}/,
  );
});

test("Alo 1.281: Verdrahtung — Wochen-Chips im Stundenplan, Kopfzähler im Wochenblick", () => {
  const timetableCard = read("src/components/DashboardTimetableCard.tsx");
  const week = read("src/components/DashboardWeekCard.tsx");
  const lib = read("src/lib/timetable.ts");

  assert.match(lib, /export function countEntriesPerDay/);

  // Stundenplan: 7 Chip-Spalten mit echten Zählern, heute hervorgehoben,
  // jedes Chip hat einen echten title (Screenreader/Tooltip)
  assert.match(timetableCard, /countEntriesPerDay\(entries\)/);
  assert.match(timetableCard, /aria-label="Termine pro Wochentag"/);
  assert.match(timetableCard, /grid-cols-7/);
  assert.match(timetableCard, /\{dayLabel\.slice\(0, 2\)\}/);
  assert.match(timetableCard, /\{perDay\[index\]\}/);
  assert.match(timetableCard, /index === todayIdx/);

  // Wochenblick: ehrlicher Kopfzähler der Vorschau
  assert.match(week, /kommende Termine/);
  assert.match(week, /loaded && slots\.length > 0/);
});
