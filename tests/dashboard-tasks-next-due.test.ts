import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  countTasksWithoutDue,
  describeTasksSummary,
  formatDueLong,
  nextDueTask,
  type DashboardTask,
} from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

function openTask(id: string, due?: string): DashboardTask {
  return { id, title: `Aufgabe ${id}`, done: false, ...(due ? { due } : {}) };
}

describe("nextDueTask + formatDueLong (Alo 1.297)", () => {
  const tasks = [
    openTask("a", "2026-12-11"),
    openTask("b", "2026-12-09"), // heute — die nächste Fälligkeit
    openTask("c", "2026-12-01"), // überfällig — zählt nicht
  ];
  tasks.push({ id: "d", title: "Fertig", done: true, due: "2026-12-09" });

  it("wählt die nächste offene Fälligkeit heute oder später", () => {
    const next = nextDueTask(tasks, "2026-12-09");
    assert.ok(next);
    assert.equal(next.id, "b");
    assert.equal(nextDueTask(tasks, "2026-12-10")?.id, "a");
  });

  it("ohne Kandidatin oder mit ungültigem today ehrlich null", () => {
    assert.equal(nextDueTask([], "2026-12-09"), null);
    assert.equal(nextDueTask([openTask("a", "2026-12-01")], "2026-12-09"), null);
    assert.equal(nextDueTask(tasks, "kein-datum"), null);
  });

  it("formatDueLong liefert echtes Wochentags-Datumsformat", () => {
    assert.equal(formatDueLong("2026-12-11"), "Freitag, 11.12.2026");
    assert.equal(formatDueLong("nicht-ein-datum"), "nicht-ein-datum");
  });
});

describe("countTasksWithoutDue (Alo 1.298)", () => {
  it("zählt nur offene Aufgaben ohne Fälligkeit", () => {
    const tasks = [
      openTask("a"),
      openTask("b"),
      openTask("c", "2026-12-11"),
      { id: "d", title: "Fertig", done: true },
    ];
    assert.equal(countTasksWithoutDue(tasks), 2);
    assert.equal(countTasksWithoutDue([]), 0);
  });
});

describe("describeTasksSummary (Alo 1.299)", () => {
  it("nennt nur wahre Teile", () => {
    const tasks = [
      openTask("a", "2026-12-09"),
      openTask("b", "2026-12-01"),
      { id: "c", title: "Fertig", done: true },
    ];
    assert.equal(
      describeTasksSummary(tasks, "2026-12-09"),
      "2 Aufgaben offen, 1 heute fällig, 1 überfällig, 1 erledigt",
    );
  });

  it("ehrliche Ruhemeldung ohne Aufgaben", () => {
    assert.equal(describeTasksSummary([], "2026-12-09"), "Keine Aufgaben eingetragen.");
  });
});

describe("Aufgaben-Widget-Verdrahtung (Alo 1.297–1.299)", () => {
  it("das Widget nutzt alle drei Helfer", () => {
    assert.match(cardSource, /nextDueTask\(tasks, today\)/);
    assert.match(cardSource, /Nächste fällig:/);
    assert.match(cardSource, /formatDueLong\(nextDue\.due\)/);
    assert.match(cardSource, /countTasksWithoutDue\(tasks\)/);
    assert.match(cardSource, /Fälligkeit/);
    assert.match(cardSource, /className="sr-only">\{tasksSummary\}/);
  });
});
