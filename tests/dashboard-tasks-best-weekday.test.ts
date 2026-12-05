import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { bestDoneWeekday, type DashboardTask } from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

function done(id: string, doneAt: string): DashboardTask {
  return { id, title: `Aufgabe ${id}`, done: true, doneAt };
}

describe("bestDoneWeekday (Alo 1.288)", () => {
  it("findet den echten Spitzen-Wochentag im Rückblickzeitraum", () => {
    // 9.12.2026 ist Mittwoch. Montage: 7.12. + 30.11. (2), Freitage: 4.12. (1).
    const tasks = [
      done("a", "2026-12-07T10:00:00.000Z"), // Montag
      done("b", "2026-11-30T10:00:00.000Z"), // Montag
      done("c", "2026-12-04T10:00:00.000Z"), // Freitag
    ];
    assert.deepEqual(bestDoneWeekday(tasks, "2026-12-09"), { weekday: 1, count: 2 });
  });

  it("respektiert den 30-Tage-Zeitraum ehrlich", () => {
    const tasks = [
      done("a", "2026-10-01T10:00:00.000Z"), // vor dem Fenster
      done("b", "2026-12-09T20:00:00.000Z"), // heute (abends)
    ];
    assert.deepEqual(bestDoneWeekday(tasks, "2026-12-09"), { weekday: 3, count: 1 });
  });

  it("ohne echte Zeitstempel ehrlich null", () => {
    assert.deepEqual(bestDoneWeekday([], "2026-12-09"), { weekday: null, count: 0 });
    assert.deepEqual(bestDoneWeekday([{ id: "x", title: "Alt", done: true }], "2026-12-09"), {
      weekday: null,
      count: 0,
    });
    assert.deepEqual(bestDoneWeekday([], "kein-datum"), { weekday: null, count: 0 });
  });
});

describe("Aufgaben-Widget-Verdrahtung (Alo 1.288)", () => {
  it("das Widget zeigt den Rückblick nur bei echten Erledigungen", () => {
    assert.match(cardSource, /bestDoneWeekday\(tasks, today\)/);
    assert.match(cardSource, /Meist erledigt am:/);
    assert.match(cardSource, /bestWeekday\.weekday !== null/);
    assert.match(cardSource, /in 30 Tagen/);
  });
});
