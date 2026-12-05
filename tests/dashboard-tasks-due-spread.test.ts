import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  countTasksDoneWithoutDoneAt,
  dueLabelForTask,
  formatDueShort,
  taskDueSpread,
  type DashboardTask,
} from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

const today = "2026-12-09";

const tasks: DashboardTask[] = [
  { id: "a", title: "Mathe", done: false, createdAt: "2026-12-01", due: "2026-12-08" },
  { id: "b", title: "Englisch", done: false, createdAt: "2026-12-01", due: today },
  { id: "c", title: "Sport", done: false, createdAt: "2026-12-01", due: "2026-12-21" },
  { id: "d", title: "Alt", done: true, createdAt: "2026-12-01", due: "2026-12-02" },
  { id: "e", title: "Ohne-Stempel", done: true, createdAt: "2026-12-01" },
];

describe("taskDueSpread (Alo 1.320)", () => {
  it("nennt echte früheste und späteste Fälligkeit (inkl. überfällig)", () => {
    assert.deepEqual(taskDueSpread(tasks, today), { earliest: "2026-12-08", latest: "2026-12-21" });
  });
  it("liefert ehrlich null bei weniger als zwei verschiedenen Daten", () => {
    assert.equal(taskDueSpread([tasks[0]!], today), null);
    assert.equal(taskDueSpread([], today), null);
  });
});

describe("countTasksDoneWithoutDoneAt (Alo 1.321)", () => {
  it("zählt nur erledigte Aufgaben ohne echten Zeitstempel", () => {
    // Beide erledigten Aufgaben ("Alt" und "Ohne-Stempel") haben keinen doneAt.
    assert.equal(countTasksDoneWithoutDoneAt(tasks), 2);
    assert.equal(countTasksDoneWithoutDoneAt([]), 0);
  });
});

describe("dueLabelForTask (Alo 1.322)", () => {
  it("bildet ehrliche Labels für heute, überfällig und später", () => {
    assert.equal(dueLabelForTask(tasks[1]!, today), "Heute fällig");
    assert.equal(dueLabelForTask(tasks[0]!, today), "Überfällig seit 8.12.2026");
    assert.equal(dueLabelForTask(tasks[2]!, today), "Fällig am 21.12.2026");
  });
  it("liefert für erledigte und ohne Fälligkeit ehrlich null", () => {
    assert.equal(dueLabelForTask(tasks[3]!, today), null);
    assert.equal(
      dueLabelForTask({ id: "x", title: "X", done: false, createdAt: "2026-12-01" }, today),
      null,
    );
  });
});

describe("formatDueShort (Alo 1.322)", () => {
  it("formatiert echte ISO-Daten ehrlich kurz", () => {
    assert.equal(formatDueShort("2026-12-09"), "9.12.2026");
    assert.equal(formatDueShort("kaputt"), "kaputt");
  });
});

describe("Widget-Verdrahtung (Alo 1.320–1.322)", () => {
  it("zeigt Spannweite, Zeitstempel-Hinweis und nutzt das gemeinsame Label", () => {
    assert.match(cardSource, /Fälligkeiten zwischen/);
    assert.match(cardSource, /Zeitstempel/);
    assert.match(cardSource, /dueLabelForTask\(task, today\)/);
    assert.doesNotMatch(cardSource, /function formatDue\(/);
  });
});
