import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  averageEntriesPerActiveDay,
  countEntriesWithoutRoom,
  timetableDurationBuckets,
  type TimetableEntry,
} from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

const entries: TimetableEntry[] = [
  { id: "a", day: 0, start: "08:00", end: "08:45", title: "Kurz" },
  { id: "b", day: 0, start: "10:00", end: "11:30", title: "Mittel" },
  { id: "c", day: 2, start: "14:00", end: "17:00", title: "Lang", room: "A101" },
  { id: "d", day: 4, start: "09:00", end: "09:45", title: "Kurz-2" },
];

describe("countEntriesWithoutRoom (Alo 1.330)", () => {
  it("z\u00e4hlt echte Eintr\u00e4ge ohne Raum ehrlich", () => {
    assert.equal(countEntriesWithoutRoom(entries), 3);
    assert.equal(countEntriesWithoutRoom([]), 0);
  });
});

describe("averageEntriesPerActiveDay (Alo 1.331)", () => {
  it("rechnet \u00d8 nur \u00fcber aktive Tage, auf 1 Dezimale gerundet", () => {
    // 4 Eintr\u00e4ge auf 3 aktiven Tagen (Mo, Mi, Fr) = 1,3.
    assert.equal(averageEntriesPerActiveDay(entries), 1.3);
    assert.equal(averageEntriesPerActiveDay([]), null);
  });
});

describe("timetableDurationBuckets (Alo 1.332)", () => {
  it("sortiert echte Dauern ehrlich in kurz/mittel/lang", () => {
    assert.deepEqual(timetableDurationBuckets(entries), { short: 2, medium: 1, long: 1 });
    assert.deepEqual(timetableDurationBuckets([]), { short: 0, medium: 0, long: 0 });
  });
  it("hat ehrliche Grenzen: genau 45 = kurz, genau 90 = mittel", () => {
    const borders: TimetableEntry[] = [
      { id: "x", day: 0, start: "08:00", end: "08:45", title: "45" },
      { id: "y", day: 1, start: "08:00", end: "09:30", title: "90" },
    ];
    assert.deepEqual(timetableDurationBuckets(borders), { short: 1, medium: 1, long: 0 });
  });
});

describe("Widget-Verdrahtung (Alo 1.330\u20131.332)", () => {
  it("zeigt Raum-L\u00fccken, \u00d8-Wert und Dauer-Buckets", () => {
    assert.match(cardSource, /ohne Raum:/);
    assert.match(cardSource, /je Aktivtag/);
    assert.match(cardSource, /kurz \(bis 45 min\)/);
    assert.match(cardSource, /lang \(über 90 min\)/);
    assert.match(cardSource, /timetableDurationBuckets\(entries\)/);
  });
});
