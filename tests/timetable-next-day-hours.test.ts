import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  busiestWeekdayMinutes,
  countTimetableTitles,
  nextTimetableDay,
  sumSlotMinutes,
  type TimetableEntry,
} from "../src/lib/timetable";

const timetableSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);
const weekSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

const entries: TimetableEntry[] = [
  { id: "a", day: 0, start: "08:00", end: "09:30", title: "Mathe" },
  { id: "b", day: 0, start: "10:00", end: "11:00", title: "Mathe" },
  { id: "c", day: 2, start: "14:00", end: "17:00", title: "Sport" },
];

// Mittwoch, 9.12.2026, 12:00 (Tag-Index 2).
const wednesday = new Date(2026, 11, 9, 12, 0, 0, 0);

describe("nextTimetableDay (Alo 1.333)", () => {
  it("nennt das erste echte Datum ab heute mit echter Terminanzahl", () => {
    // Heute (Mi) hat Termine \u2192 ehrlich heute, 1 Termin.
    const today = nextTimetableDay(entries, wednesday);
    assert.ok(today);
    assert.equal(today.date.getDate(), 9);
    assert.equal(today.count, 1);
    // Ohne heutige Termine: n\u00e4chster Tag ist Montag (14.12.), 2 Termine.
    const mondayNext = nextTimetableDay(
      entries.filter((entry) => entry.day !== 2),
      wednesday,
    );
    assert.ok(mondayNext);
    assert.equal(mondayNext.date.getDate(), 14);
    assert.equal(mondayNext.count, 2);
  });
  it("liefert ohne Eintr\u00e4ge ehrlich null", () => {
    assert.equal(nextTimetableDay([], wednesday), null);
  });
});

describe("busiestWeekdayMinutes (Alo 1.334)", () => {
  it("nennt den vollsten Tag MIT echter Minutenzahl", () => {
    // Montag: 90 + 60 = 150 min; Mittwoch: 180 min \u2192 Mittwoch gewinnt.
    assert.deepEqual(busiestWeekdayMinutes(entries), { day: 2, minutes: 180 });
    assert.equal(busiestWeekdayMinutes([]), null);
  });
});

describe("sumSlotMinutes (Alo 1.335)", () => {
  it("summiert echte Blockl\u00e4ngen", () => {
    assert.equal(sumSlotMinutes(entries.map((entry) => ({ entry }))), 90 + 60 + 180);
    assert.equal(sumSlotMinutes([]), 0);
  });
});

describe("countTimetableTitles (Alo 1.336)", () => {
  it("z\u00e4hlt echte verschiedene Titel", () => {
    assert.equal(countTimetableTitles(entries), 2);
    assert.equal(countTimetableTitles([]), 0);
  });
});

describe("Widget-Verdrahtung (Alo 1.333\u20131.336)", () => {
  it("zeigt n\u00e4chsten Termin-Tag, vollsten Tag mit Minuten und Stunden-Summen", () => {
    assert.match(timetableSource, /n\u00e4chster Termin-Tag:/);
    assert.match(timetableSource, /busiestWeekdayMinutes\(entries\)/);
    assert.match(timetableSource, /countTimetableTitles\(entries\)/);
    assert.match(timetableSource, /busiestWeekday\(entries\)/);
    assert.match(weekSource, /sumSlotMinutes\(group\)/);
    assert.match(weekSource, /insgesamt/);
  });
});
