import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  longestDoneStreak,
  overdueTitles,
  sortTasksForDisplay,
  type DashboardTask,
} from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

function openTask(id: string, title: string, due?: string): DashboardTask {
  return { id, title, done: false, ...(due ? { due } : {}) };
}

describe("sortTasksForDisplay (Alo 1.300)", () => {
  it("offene zuerst (nach Fälligkeit, ohne Fälligkeit ans Ende), erledigt ans Ende", () => {
    const tasks = [
      { id: "done", title: "Fertig", done: true },
      openTask("c", "Ohne Datum"),
      openTask("b", "Später", "2026-12-20"),
      openTask("a", "Früher", "2026-12-11"),
    ];
    assert.deepEqual(
      sortTasksForDisplay(tasks).map((task) => task.id),
      ["a", "b", "c", "done"],
    );
  });

  it("die übergebene Liste selbst bleibt unangetastet", () => {
    const tasks = [openTask("b", "Zweitens"), openTask("a", "Erstens")];
    const copy = [...tasks];
    sortTasksForDisplay(tasks);
    assert.deepEqual(tasks, copy);
  });
});

describe("overdueTitles (Alo 1.301)", () => {
  it("liefert die ältesten überfälligen Titel zuerst, Rest ehrlich gezählt", () => {
    const tasks = [
      openTask("a", "Alt", "2026-11-01"),
      openTask("b", "Mittel", "2026-12-01"),
      openTask("c", "Neu", "2026-12-08"),
      openTask("d", "Offen ohne Datum"),
      openTask("e", "Zukunft", "2026-12-20"),
    ];
    assert.deepEqual(overdueTitles(tasks, "2026-12-09"), {
      titles: ["Alt", "Mittel", "Neu"],
      hidden: 0,
    });
    const withLimit = overdueTitles(
      [...tasks, openTask("f", "Noch älter", "2026-10-01")],
      "2026-12-09",
      2,
    );
    assert.deepEqual(withLimit, { titles: ["Noch älter", "Alt"], hidden: 2 });
  });

  it("ohne Überfällige oder mit ungültigem today ehrlich leer", () => {
    assert.deepEqual(overdueTitles([], "2026-12-09"), { titles: [], hidden: 0 });
    assert.deepEqual(overdueTitles([], "kein-datum"), { titles: [], hidden: 0 });
  });
});

describe("longestDoneStreak (Alo 1.302)", () => {
  it("findet die längste echte Kette über den ganzen Verlauf", () => {
    const tasks: DashboardTask[] = [
      { id: "1", title: "T1", done: true, doneAt: "2026-12-08T10:00:00.000Z" },
      { id: "2", title: "T2", done: true, doneAt: "2026-12-07T10:00:00.000Z" },
      { id: "3", title: "T3", done: true, doneAt: "2026-12-06T10:00:00.000Z" },
      // Lücke am 5.12.
      { id: "4", title: "T4", done: true, doneAt: "2026-12-03T10:00:00.000Z" },
      { id: "5", title: "T5", done: true, doneAt: "2026-12-02T10:00:00.000Z" },
    ];
    assert.equal(longestDoneStreak(tasks, "2026-12-09"), 3);
  });

  it("nur echte Zeitstempel zählen; ohne Datum ehrlich 0", () => {
    assert.equal(longestDoneStreak([{ id: "x", title: "Alt", done: true }], "2026-12-09"), 0);
    assert.equal(longestDoneStreak([], "kein-datum"), 0);
  });
});

describe("Aufgaben-Widget-Verdrahtung (Alo 1.300–1.302)", () => {
  it("das Widget rendert sortiert, mit Überfällig-Vorschau und Best-Serie", () => {
    assert.match(cardSource, /sortTasksForDisplay\(filtered\)/);
    assert.match(cardSource, /displayTasks\.map\(/);
    assert.match(cardSource, /Überfällig: \{overdue\.titles\.join/);
    assert.match(cardSource, /Beste Serie:/);
    assert.match(cardSource, /longestDoneStreak\(tasks, today\)/);
  });
});
