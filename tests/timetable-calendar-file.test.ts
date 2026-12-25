import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { timetableCalendarFile } from "../src/lib/timetable-calendar-file";

const entry = {
  id: "slot-1",
  day: 4,
  title: "Mathe, Übung; Hausaufgabe",
  start: "08:00",
  end: "09:00",
  room: "Raum 2",
  teacher: "Privat",
};
const date = new Date(2026, 11, 25, 8);
const now = new Date(2026, 11, 25, 7);
const stamp = (value: Date) =>
  value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

test("single occurrence matches device-local times and excludes teacher/account data", () => {
  const file = timetableCalendarFile({ entry, date }, now);
  assert.ok(file.includes(`DTSTART:${stamp(date)}\r\n`));
  assert.ok(file.includes(`DTEND:${stamp(new Date(2026, 11, 25, 9))}\r\n`));
  assert.ok(file.includes("SUMMARY:Mathe\\, Übung\\; Hausaufgabe"));
  assert.ok(file.includes("LOCATION:Raum 2"));
  assert.equal((file.match(/BEGIN:VEVENT/g) ?? []).length, 1);
  assert.doesNotMatch(file, /Privat|RRULE|ATTENDEE|ORGANIZER|userId/);
  assert.ok(file.endsWith("END:VCALENDAR\r\n"));
});

test("injection remains escaped text and line folding respects UTF-8 bytes", () => {
  const title = "ä🙂".repeat(45) + "\r\nATTENDEE:malicious";
  const file = timetableCalendarFile({ entry: { ...entry, title }, date }, now);
  for (const line of file.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75);
  }
  const unfolded = file.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("\\nATTENDEE:malicious"));
  assert.doesNotMatch(unfolded, /\r\nATTENDEE:/);
});

test("invalid time, day, id and DST transition do not silently export wrong times", () => {
  assert.throws(() => timetableCalendarFile({ entry: { ...entry, end: "07:00" }, date }, now));
  assert.throws(() => timetableCalendarFile({ entry: { ...entry, day: 2 }, date }, now));
  assert.throws(() => timetableCalendarFile({ entry: { ...entry, id: "a\n" }, date }, now));
  for (const day of [new Date(2026, 2, 8), new Date(2026, 2, 29)]) {
    const late = new Date(day);
    late.setHours(23, 59);
    if (day.getTimezoneOffset() !== late.getTimezoneOffset()) {
      assert.throws(() =>
        timetableCalendarFile({ entry: { ...entry, day: 6 }, date: day }, now),
      );
    }
  }
});

test("export only exists in an expanded appointment and uses explicit click", () => {
  const source = readFileSync("src/components/DashboardWeekCard.tsx", "utf8");
  const details = source.slice(source.indexOf("<details className=\"group\">"));
  assert.match(details, /downloadTimetableCalendarFile\(\{ entry, date \}, new Date\(\)\)/);
  assert.match(details, /Nur dieses Datum, Titel, Uhrzeit und ggf. Raum. Keine Lehrkraft./);
  assert.match(source, /<AccountWeekCard key=\{userId\}/);
});
