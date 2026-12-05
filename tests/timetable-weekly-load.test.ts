import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { totalTimetableMinutes, type TimetableEntry } from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

const entry: TimetableEntry = {
  id: "tt-1",
  day: 0,
  start: "09:00",
  end: "10:30",
  title: "Mathe",
};

describe("totalTimetableMinutes (Alo 1.289)", () => {
  it("summiert echte Endminus-Start-Minuten", () => {
    assert.equal(totalTimetableMinutes([entry]), 90);
    assert.equal(
      totalTimetableMinutes([entry, { ...entry, id: "tt-2", start: "14:00", end: "15:00" }]),
      150,
    );
  });

  it("ohne Einträge ehrlich 0", () => {
    assert.equal(totalTimetableMinutes([]), 0);
  });
});

describe("Stundenplan-Verdrahtung (Alo 1.289)", () => {
  it("das Widget zeigt die echte Wochenlast über formatDuration", () => {
    assert.match(cardSource, /totalTimetableMinutes\(entries\)/);
    assert.match(cardSource, /\{formatDuration\(weeklyMinutes\)\} pro Woche/);
  });
});
