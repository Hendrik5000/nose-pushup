import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  countEarlyStarts,
  countLateEnds,
  hasWeekendEntries,
  type TimetableEntry,
} from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

const entries: TimetableEntry[] = [
  { id: "a", day: 0, start: "07:30", end: "09:00", title: "Fr\u00fch" },
  { id: "b", day: 2, start: "14:00", end: "18:30", title: "Sp\u00e4t" },
  { id: "c", day: 5, start: "10:00", end: "11:00", title: "Samstag" },
  { id: "d", day: 3, start: "09:00", end: "17:00", title: "Normal" },
];

describe("countEarlyStarts (Alo 1.327)", () => {
  it("z\u00e4hlt echte Starts vor der Schwelle", () => {
    assert.equal(countEarlyStarts(entries), 1);
    assert.equal(countEarlyStarts(entries, "19:00"), 4);
    assert.equal(countEarlyStarts([]), 0);
  });
  it("z\u00e4hlt Starts genau auf der Schwelle ehrlich nicht mit", () => {
    assert.equal(countEarlyStarts(entries, "07:30"), 0);
  });
});

describe("countLateEnds (Alo 1.328)", () => {
  it("z\u00e4hlt echte Enden nach der Schwelle", () => {
    assert.equal(countLateEnds(entries), 1);
    assert.equal(countLateEnds(entries, "08:00"), 4);
    assert.equal(countLateEnds([]), 0);
  });
});

describe("hasWeekendEntries (Alo 1.329)", () => {
  it("erkennt echte Samstag-/Sonntags-Termine (Index 5/6, 0 = Montag)", () => {
    assert.equal(hasWeekendEntries(entries), true);
    assert.equal(hasWeekendEntries(entries.slice(0, 2).concat(entries[3]!)), false);
    assert.equal(hasWeekendEntries([]), false);
  });
});

describe("Widget-Verdrahtung (Alo 1.327\u20131.329)", () => {
  it("zeigt Randzeiten und Wochenend-Hinweis", () => {
    assert.match(cardSource, /vor 09:00:/);
    assert.match(cardSource, /nach 17:00:/);
    assert.match(cardSource, /Termine am Wochenende/);
    assert.match(cardSource, /countEarlyStarts\(entries\)/);
    assert.match(cardSource, /hasWeekendEntries\(entries\)/);
  });
});
