import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { oldestOverdueAgeDays, type DashboardTask } from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

function openTask(id: string, due?: string): DashboardTask {
  return { id, title: `Aufgabe ${id}`, done: false, ...(due ? { due } : {}) };
}

describe("oldestOverdueAgeDays (Alo 1.291)", () => {
  it("misst das ehrliche Alter der ältesten überfälligen Aufgabe", () => {
    const tasks = [
      openTask("a", "2026-12-08"), // 1 Tag überfällig
      openTask("b", "2026-12-01"), // 8 Tage überfällig — älteste
      openTask("c", "2026-12-09"), // heute fällig, nicht überfällig
      openTask("d", "2026-12-15"), // zukünftig
    ];
    assert.equal(oldestOverdueAgeDays(tasks, "2026-12-09"), 8);
  });

  it("erledigte Aufgaben zählen nicht, auch wenn ihre Fälligkeit vergangen ist", () => {
    const tasks: DashboardTask[] = [
      { id: "x", title: "Fertig", done: true, due: "2026-11-01" },
      openTask("y", "2026-12-08"),
    ];
    assert.equal(oldestOverdueAgeDays(tasks, "2026-12-09"), 1);
  });

  it("ohne Überfällige oder mit ungültigem today ehrlich null", () => {
    assert.equal(oldestOverdueAgeDays([], "2026-12-09"), null);
    assert.equal(oldestOverdueAgeDays([openTask("a", "2026-12-09")], "2026-12-09"), null);
    assert.equal(oldestOverdueAgeDays([openTask("a", "2026-12-08")], "kein-datum"), null);
  });
});

describe("Aufgaben-Widget-Verdrahtung (Alo 1.291)", () => {
  it("das Widget nennt das Alter der ältesten Überfälligkeit", () => {
    assert.match(cardSource, /oldestOverdueAgeDays\(tasks, today\)/);
    assert.match(cardSource, /Längste Überfälligkeit:[\s\S]{0,80}\{oldestOverdue\}/);
    assert.match(cardSource, /oldestOverdue === 1 \? "Tag" : "Tage"/);
  });
});
