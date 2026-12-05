import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { formatDuration, minutesUntil } from "../src/lib/timetable";

const weekCardSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

describe("minutesUntil (Alo 1.283)", () => {
  const now = new Date(2026, 11, 9, 10, 0, 0, 0);

  it("rechent echte Zukunftsminuten, aufrundend (nie 'in 0 min')", () => {
    assert.equal(minutesUntil(new Date(2026, 11, 9, 10, 45, 0, 0), now), 45);
    // 30,5 Sekunden in der Zukunft -> 1 Minute (aufgerundet).
    assert.equal(minutesUntil(new Date(2026, 11, 9, 10, 0, 30, 500), now), 1);
    // Mehr als eine Stunde -> 60-Minuten-Schritte.
    assert.equal(minutesUntil(new Date(2026, 11, 9, 12, 5, 0, 0), now), 125);
  });

  it("liefert null, wenn der Zeitpunkt erreicht oder vergangen ist", () => {
    assert.equal(minutesUntil(now, now), null);
    assert.equal(minutesUntil(new Date(2026, 11, 8, 23, 0, 0, 0), now), null);
  });
});

describe("formatDuration (Alo 1.283)", () => {
  it("formatiert ehrlich: Minuten, Stunden, gemischt", () => {
    assert.equal(formatDuration(45), "45 min");
    assert.equal(formatDuration(60), "1 h");
    assert.equal(formatDuration(125), "2 h 5 min");
    assert.equal(formatDuration(1), "1 min");
  });
});

describe("Wochenblick-Verdrahtung (Alo 1.283)", () => {
  it("der 'Als Nächstes'-Hero nutzt minutesUntil(nextUp.date, now) + formatDuration", () => {
    assert.match(weekCardSource, /minutesUntil\(nextUp\.date, now\)/);
    assert.match(weekCardSource, /in \{formatDuration\(until\)\}/);
    assert.match(
      weekCardSource,
      /import \{[\s\S]*formatDuration[\s\S]*minutesUntil[\s\S]*\} from "@\/lib\/timetable"/,
    );
  });
});
