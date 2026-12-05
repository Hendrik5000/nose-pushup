import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { taskStreak, type DashboardTask } from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

function done(id: string, doneAt: string): DashboardTask {
  return { id, title: `Aufgabe ${id}`, done: true, doneAt };
}

describe("taskStreak (Alo 1.287)", () => {
  it("zählt echte aufeinanderfolgende Tage rückwärts ab heute", () => {
    const tasks = [
      done("a", "2026-12-09T10:00:00.000Z"),
      done("b", "2026-12-08T10:00:00.000Z"),
      done("c", "2026-12-07T10:00:00.000Z"),
      // Lücke am 6.12. — der Streak endet ehrlich davor.
      done("d", "2026-12-05T10:00:00.000Z"),
    ];
    const streak = taskStreak(tasks, "2026-12-09");
    assert.deepEqual(streak, { days: 3, endedToday: true });
  });

  it("ohne heutige Erledigung zählt der Streak ehrlich bis gestern", () => {
    const tasks = [done("a", "2026-12-08T10:00:00.000Z"), done("b", "2026-12-07T10:00:00.000Z")];
    const streak = taskStreak(tasks, "2026-12-09");
    assert.deepEqual(streak, { days: 2, endedToday: false });
  });

  it("ohne echte Zeitstempel ehrlich null", () => {
    assert.deepEqual(taskStreak([{ id: "x", title: "Alt", done: true }], "2026-12-09"), {
      days: 0,
      endedToday: false,
    });
    assert.deepEqual(taskStreak([], "2026-12-09"), { days: 0, endedToday: false });
    assert.deepEqual(taskStreak([], "kein-datum"), { days: 0, endedToday: false });
  });
});

describe("Aufgaben-Widget-Verdrahtung (Alo 1.287)", () => {
  it("das Widget zeigt den ehrlichen Streak mit 'zuletzt gestern'-Hinweis", () => {
    assert.match(cardSource, /taskStreak\(tasks, today\)/);
    assert.match(cardSource, /in Folge erledigt/);
    assert.match(cardSource, /\(zuletzt gestern\)/);
    assert.match(cardSource, /streak\.endedToday/);
  });
});
