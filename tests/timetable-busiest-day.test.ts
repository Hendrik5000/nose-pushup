import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { busiestWeekday, type TimetableEntry } from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

function entry(id: string, day: number): TimetableEntry {
  return { id, day, start: "09:00", end: "10:00", title: `Fach ${id}` };
}

describe("busiestWeekday (Alo 1.290)", () => {
  it("findet den Wochentag mit den meisten echten Terminen (0 = Montag)", () => {
    const entries = [entry("a", 0), entry("b", 0), entry("c", 2), entry("d", 4)];
    assert.equal(busiestWeekday(entries), 0);
  });

  it("Gleichstand deterministisch: der frühere Wochentag gewinnt", () => {
    const entries = [entry("a", 2), entry("b", 4)];
    assert.equal(busiestWeekday(entries), 2);
  });

  it("ohne Termine ehrlich null", () => {
    assert.equal(busiestWeekday([]), null);
  });
});

describe("Stundenplan-Verdrahtung (Alo 1.290)", () => {
  it("das Widget nennt den vollsten Tag nur bei echten Terminen", () => {
    // Seit Alo 1.334 zeigt das Widget den vollsten Tag MIT echter Minutenzahl.
    assert.match(cardSource, /busiestWeekday\(entries\)/);
    assert.match(cardSource, /vollster Tag: \{TIMETABLE_DAYS\[busiestMinutes\.day\]\}/);
    assert.match(cardSource, /formatDuration\(busiestMinutes\.minutes\)/);
  });
});
