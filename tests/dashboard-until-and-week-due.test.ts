import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { countTasksDueUntil, type DashboardTask } from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTimetableCard.tsx", import.meta.url),
  "utf8",
);
const weekCardSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

function openTask(id: string, due: string): DashboardTask {
  return { id, title: `Aufgabe ${id}`, done: false, due };
}

describe("countTasksDueUntil (Alo 1.310)", () => {
  it("zählt offene Fälligkeiten heute bis Horizon, ohne Überfällige", () => {
    const tasks = [
      openTask("a", "2026-12-09"), // heute — zählt
      openTask("b", "2026-12-14"), // innerhalb 7 Tage — zählt
      openTask("c", "2026-12-16"), // außerhalb — zählt nicht
      openTask("d", "2026-12-01"), // überfällig — zählt nicht
      { id: "e", title: "Fertig", done: true, due: "2026-12-10" },
    ];
    assert.equal(countTasksDueUntil(tasks, "2026-12-09"), 2);
    assert.equal(countTasksDueUntil(tasks, "2026-12-09", 1), 1);
  });

  it("ohne Aufgaben oder mit ungültigem today ehrlich 0", () => {
    assert.equal(countTasksDueUntil([], "2026-12-09"), 0);
    assert.equal(countTasksDueUntil([openTask("a", "2026-12-10")], "kein-datum"), 0);
  });
});

describe("Verdrahtung (Alo 1.309 + 1.310)", () => {
  it("Stundenplan zeigt 'in X min' am Als-Nächstes-Termin", () => {
    assert.match(cardSource, /until=\{/);
    assert.match(cardSource, /slot\.next\?\.id === entry\.id/);
    assert.match(cardSource, /in \{formatDuration\(until\)\}/);
  });

  it("Wochenblick zeigt die ehrliche 7-Tage-Fälligkeits-Vorausschau", () => {
    assert.match(weekCardSource, /countTasksDueUntil\(tasks, today\)/);
    assert.match(weekCardSource, /Fällig in den nächsten 7 Tagen: \{dueWeek\}/);
  });
});
