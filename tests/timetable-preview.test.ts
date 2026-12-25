import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { timetableDraftConflicts, upcomingTimetableDates } from "../src/lib/timetable-preview";

const key = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
const keys = (dates: Date[]) => dates.map(key);

test("weekly draft previews cross month and year boundaries in local time", () => {
  assert.deepEqual(
    keys(upcomingTimetableDates(4, "08:00", "09:00", new Date(2026, 11, 25, 7, 59))),
    ["2026-12-25", "2027-01-01", "2027-01-08"],
  );
  assert.deepEqual(
    keys(upcomingTimetableDates(4, "08:00", "09:00", new Date(2026, 11, 25, 8, 1))),
    ["2027-01-01", "2027-01-08", "2027-01-15"],
  );
  assert.deepEqual(keys(upcomingTimetableDates(0, "08:00", "09:00", new Date(2026, 11, 27, 19))), [
    "2026-12-28",
    "2027-01-04",
    "2027-01-11",
  ]);
  assert.deepEqual(keys(upcomingTimetableDates(3, "08:00", "09:00", new Date(2024, 1, 29, 8))), [
    "2024-02-29",
    "2024-03-07",
    "2024-03-14",
  ]);
});

test("invalid draft day, time or clock does not predict appointments", () => {
  const now = new Date(2026, 11, 25);
  assert.deepEqual(upcomingTimetableDates(7, "08:00", "09:00", now), []);
  assert.deepEqual(upcomingTimetableDates(2, "09:00", "08:00", now), []);
  assert.deepEqual(upcomingTimetableDates(2, "8:00", "09:00", now), []);
  assert.deepEqual(upcomingTimetableDates(2, "08:00", "09:00", new Date(NaN)), []);
});

test("new and edited timetable drafts show optional, honest preview before saving", () => {
  const source = readFileSync("src/components/DashboardTimetableCard.tsx", "utf8");
  assert.equal((source.match(/<TimetablePreview/g) ?? []).length, 2);
  assert.match(source, /title\.trim\(\) \? upcomingTimetableDates/);
  assert.match(source, /Ferien und Ausfälle sind nicht berücksichtigt/);
  assert.match(source, /Noch nicht gespeichert/);
  const component = source.slice(
    source.indexOf("function TimetablePreview("),
    source.indexOf("function TimetableEditor("),
  );
  assert.doesNotMatch(component, /localStorage|onSave|persist|fetch\(/);
});

test("a skipped daylight-saving wall-clock time is not silently shifted", () => {
  const cases = [
    { now: new Date(2026, 2, 8, 0), day: 8 },
    { now: new Date(2026, 2, 29, 0), day: 29 },
  ];
  for (const { now, day } of cases) {
    const localStart = new Date(2026, 2, day, 2, 30);
    if (localStart.getHours() === 2) continue;
    const dates = upcomingTimetableDates(6, "02:30", "04:00", now);
    assert.equal(dates.length, 3);
    assert.notEqual(key(dates[0]), key(now));
    assert.equal(dates[0].getDay(), 0);
  }
});

test("draft conflicts preview exact overlap, exclude self only while editing", () => {
  const entries = [
    { id: "original", title: "Mathe", day: 0, start: "08:00", end: "09:00" },
    { id: "later", title: "Sport", day: 0, start: "08:45", end: "10:00" },
    { id: "adjacent", title: "IT", day: 0, start: "09:30", end: "11:00" },
    { id: "otherDay", title: "Deutsch", day: 1, start: "08:00", end: "09:00" },
  ];
  const result = timetableDraftConflicts(entries, 0, "08:30", "09:30");
  assert.deepEqual(result, [
    { id: "original", title: "Mathe", overlapStart: "08:30", overlapEnd: "09:00" },
    { id: "later", title: "Sport", overlapStart: "08:45", overlapEnd: "09:30" },
  ]);
  assert.deepEqual(
    timetableDraftConflicts(entries, 0, "08:30", "09:30", "original"),
    result.slice(1),
  );
  assert.deepEqual(timetableDraftConflicts(entries, 0, "09:30", "08:30"), []);
  assert.equal(entries.length, 4);
});

test("add and edit/copy previews use existing entries without writing them", () => {
  const source = readFileSync("src/components/DashboardTimetableCard.tsx", "utf8");
  assert.match(source, /excludeId=\{mode === "edit" \? entry.id : undefined\}/);
  assert.match(source, /Überschneidungen im Wochenplan/);
  assert.match(source, /item.overlapStart/);
});
