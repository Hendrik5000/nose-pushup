import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { describeTimetableSummary, type TimetableEntry } from "../src/lib/timetable";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);

const wednesday = new Date();
wednesday.setFullYear(2026, 11, 9); // Mittwoch
wednesday.setHours(12, 0, 0, 0);

function entry(id: string, day: number, start: string, end: string): TimetableEntry {
  return { id, day, start, end, title: `Fach ${id}` };
}

describe("describeTimetableSummary (Alo 1.296)", () => {
  it("nennt nur wahre Teile aus den echten Einträgen", () => {
    const entries = [
      entry("a", 2, "09:00", "10:00"),
      entry("b", 2, "14:00", "15:00"),
      entry("c", 0, "08:00", "09:30"),
    ];
    assert.equal(
      describeTimetableSummary(entries, wednesday),
      "3 Termine diese Woche, heute 2 Termine, 2 h 30 min",
    );
  });

  it("leere Teile werden ehrlich weggelassen", () => {
    const entries = [entry("a", 4, "09:00", "10:00")];
    assert.equal(describeTimetableSummary(entries, wednesday), "1 Termin diese Woche, 1 h");
  });

  it("ohne Einträge ehrliche Ruhemeldung", () => {
    assert.equal(
      describeTimetableSummary([], wednesday),
      "Keine Termine im Stundenplan eingetragen.",
    );
  });
});

describe("Stundenplan-Verdrahtung (Alo 1.296)", () => {
  it("das Widget rendert die Zusammenfassung als sr-only Paragraph", () => {
    assert.match(cardSource, /describeTimetableSummary\(entries, now\)/);
    assert.match(cardSource, /className="sr-only">\{summary\}/);
  });
});
