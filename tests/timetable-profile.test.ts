import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  freeWeekdays,
  timetableMorningAfternoon,
  timetableRooms,
  type TimetableEntry,
} from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

const entries: TimetableEntry[] = [
  { id: "a", day: 0, start: "08:00", end: "09:30", title: "Mathe", room: "A101" },
  { id: "b", day: 0, start: "14:00", end: "15:00", title: "Englisch", room: "A101" },
  { id: "c", day: 3, start: "09:00", end: "10:00", title: "Sport" },
  { id: "d", day: 4, start: "13:00", end: "14:00", title: "Kunst", room: "  " },
];

describe("timetableMorningAfternoon (Alo 1.306)", () => {
  it("verteilt nach echter Startzeit (Grenze 13:00)", () => {
    assert.deepEqual(timetableMorningAfternoon(entries), { morning: 2, afternoon: 2 });
    assert.deepEqual(timetableMorningAfternoon([]), { morning: 0, afternoon: 0 });
  });
});

describe("timetableRooms (Alo 1.307)", () => {
  it("listet echte Räume ohne Duplikate, leere Angaben ehrlich ignoriert", () => {
    assert.deepEqual(timetableRooms(entries), ["A101"]);
    assert.deepEqual(timetableRooms([]), []);
  });
});

describe("freeWeekdays (Alo 1.308)", () => {
  it("nennt die echten terminfreien Wochentage (0 = Montag)", () => {
    assert.deepEqual(freeWeekdays(entries), [1, 2, 5, 6]);
    assert.deepEqual(
      freeWeekdays([]),
      [0, 1, 2, 3, 4, 5, 6],
      "ohne Einträge sind alle sieben Tage frei — die ehrliche Antwort",
    );
  });
});

describe("Stundenplan-Verdrahtung (Alo 1.306–1.308)", () => {
  it("Kopfzeile zeigt Verteilung, Räume und freie Tage", () => {
    assert.match(cardSource, /timetableMorningAfternoon\(entries\)/);
    assert.match(cardSource, /vormittags \{timeOfDay\.morning\}/);
    assert.match(cardSource, /· Räume: \{rooms\.join/);
    assert.match(cardSource, /· frei: \{freeDays\.map/);
    assert.match(cardSource, /timetableRooms\(entries\)/);
    assert.match(cardSource, /freeWeekdays\(entries\)/);
  });
});
