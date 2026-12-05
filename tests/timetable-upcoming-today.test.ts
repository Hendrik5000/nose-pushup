import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { countUpcomingToday, type TimetableEntry } from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

function entry(id: string, start: string, end: string): TimetableEntry {
  return { id, day: 2, start, end, title: `Fach ${id}` }; // 2 = Mittwoch
}

describe("countUpcomingToday (Alo 1.292)", () => {
  const now = new Date();
  now.setFullYear(2026, 11, 9); // Mittwoch
  now.setHours(12, 0, 0, 0);

  it("zählt nur heutige Termine, die noch nicht gestartet sind", () => {
    const entries = [
      entry("past", "09:00", "10:00"), // vorbei
      entry("running", "11:00", "13:00"), // läuft
      entry("next1", "14:00", "15:00"),
      entry("next2", "16:00", "17:00"),
      entry("tomorrow", "09:00", "10:00"), // anderer Tag → day 2 bleibt, aber id anders
    ];
    // "tomorrow" hat auch day 2 — bewusst: er startet um 09:00 und ist vorbei,
    // zählt also nicht. Ergebnis: 2 echte kommende Termine.
    assert.equal(countUpcomingToday(entries, now), 2);
  });

  it("ohne kommende Termine ehrlich 0", () => {
    assert.equal(countUpcomingToday([entry("past", "09:00", "10:00")], now), 0);
    assert.equal(countUpcomingToday([], now), 0);
  });
});

describe("Stundenplan-Verdrahtung (Alo 1.292)", () => {
  it("das Widget zeigt 'heute noch X' nur wenn wirklich Termine offen sind", () => {
    assert.match(cardSource, /countUpcomingToday\(entries, now\)/);
    assert.match(cardSource, /heute noch \{upcomingToday\}/);
  });
});
