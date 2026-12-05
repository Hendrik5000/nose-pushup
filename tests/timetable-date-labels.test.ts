import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { upcomingTimetableSlots, type TimetableEntry } from "../src/lib/timetable";

function fixedNow(): Date {
  // Mittwoch, 9. Dezember 2026, 12:00 lokale Zeit.
  const now = new Date();
  now.setFullYear(2026, 11, 9);
  now.setHours(12, 0, 0, 0);
  return now;
}

describe("upcomingTimetableSlots — Labels mit echtem Datum (Alo 1.285)", () => {
  const entries: TimetableEntry[] = [
    { id: "a", day: 2, start: "15:00", end: "16:00", title: "Heute" },
    { id: "b", day: 3, start: "08:00", end: "09:00", title: "Morgen" },
    { id: "c", day: 4, start: "08:00", end: "09:00", title: "Freitag" },
  ];

  it("'Heute' und 'Morgen' tragen ihr echtes Datum", () => {
    const slots = upcomingTimetableSlots(entries, fixedNow());
    assert.equal(slots[0]!.label, "Heute · 9.12.");
    assert.equal(slots[1]!.label, "Morgen · 10.12.");
    assert.equal(slots[2]!.label, "Freitag · 11.12.");
  });

  it("am Monatswechsel stimmt das echte Datum weiterhin", () => {
    const now = fixedNow();
    now.setFullYear(2026, 11, 31); // 31. Dezember 2026, Donnerstag
    const slots = upcomingTimetableSlots(
      [
        { id: "a", day: 3, start: "15:00", end: "16:00", title: "Heute" },
        { id: "b", day: 4, start: "08:00", end: "09:00", title: "Morgen" },
      ],
      now,
    );
    assert.equal(slots[0]!.label, "Heute · 31.12.");
    assert.equal(slots[1]!.label, "Morgen · 1.1.");
  });
});
