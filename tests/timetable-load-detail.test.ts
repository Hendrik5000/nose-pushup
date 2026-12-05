import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  longestTimetableEntry,
  minutesPerDay,
  timetableDaySpan,
  timetableEntryDuration,
  type TimetableEntry,
} from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

const entries: TimetableEntry[] = [
  { id: "a", day: 0, start: "08:00", end: "09:30", title: "Mathe" },
  { id: "b", day: 0, start: "10:00", end: "11:00", title: "Englisch" },
  { id: "c", day: 3, start: "14:00", end: "17:00", title: "Sport" },
];

describe("minutesPerDay (Alo 1.303)", () => {
  it("summiert echte Minuten je Wochentag (Index 0 = Montag)", () => {
    const minutes = minutesPerDay(entries);
    assert.equal(minutes[0], 150);
    assert.equal(minutes[3], 180);
    assert.equal(minutes[1], 0);
  });

  it("ohne Einträge überall ehrlich 0", () => {
    assert.deepEqual([...minutesPerDay([])], [0, 0, 0, 0, 0, 0, 0]);
  });
});

describe("timetableDaySpan (Alo 1.304)", () => {
  it("liefert früheste Start- und späteste Endzeit", () => {
    assert.deepEqual(timetableDaySpan(entries), { start: "08:00", end: "17:00" });
    assert.equal(timetableDaySpan([]), null);
  });
});

describe("longestTimetableEntry + timetableEntryDuration (Alo 1.305)", () => {
  it("findet den Block mit der meisten echten Zeit", () => {
    assert.equal(longestTimetableEntry(entries)?.id, "c");
    assert.equal(longestTimetableEntry([]), null);
    assert.equal(timetableEntryDuration(entries[0]!), 90);
    assert.equal(timetableEntryDuration(entries[2]!), 180);
  });
});

describe("Stundenplan-Verdrahtung (Alo 1.303–1.305)", () => {
  it("Chips tragen echte Stunden im title, Kopf zeigt Spannweite + längsten Block", () => {
    assert.match(cardSource, /minutesPerDay\(entries\)/);
    assert.match(cardSource, /formatDuration\(perDayMinutes\[index\]!\)/);
    assert.match(cardSource, /timetableDaySpan\(entries\)/);
    assert.match(cardSource, /längster Block:/);
    assert.match(cardSource, /timetableEntryDuration\(longest\)/);
  });
});
