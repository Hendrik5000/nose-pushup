import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  countDuplicateTaskTitles,
  countOpenTasksWithDue,
  countTasksDueWeekend,
  doneTimesToday,
  type DashboardTask,
} from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

const today = "2026-12-09"; // Mittwoch

const tasks: DashboardTask[] = [
  { id: "a", title: "Mathe", done: false, createdAt: "2026-12-01", due: today },
  { id: "b", title: "Sport", done: false, createdAt: "2026-12-01", due: "2026-12-12" },
  { id: "c", title: "Lesen", done: false, createdAt: "2026-12-01", due: "2026-12-13" },
  { id: "d", title: "Kino", done: false, createdAt: "2026-12-01", due: "2026-12-14" },
  { id: "e", title: "Alte-Wochenende", done: false, createdAt: "2026-12-01", due: "2026-12-06" },
  {
    id: "f",
    title: "Erledigt-heute",
    done: true,
    createdAt: "2026-12-01",
    doneAt: "2026-12-09T09:15:00",
  },
  {
    id: "g",
    title: "Erledigt-heute-2",
    done: true,
    createdAt: "2026-12-01",
    doneAt: "2026-12-09T14:40:00",
  },
  {
    id: "h",
    title: "Erledigt-heute-3",
    done: true,
    createdAt: "2026-12-01",
    doneAt: "2026-12-09T08:05:00",
  },
  {
    id: "i",
    title: "Erledigt-heute-4",
    done: true,
    createdAt: "2026-12-01",
    doneAt: "2026-12-09T20:00:00",
  },
];

describe("countTasksDueWeekend (Alo 1.323)", () => {
  it("zählt nur offene Wochenend-Fälligkeiten heute oder später", () => {
    // 12.12.2026 = Samstag, 13.12.2026 = Sonntag; 6.12. liegt in der Vergangenheit.
    assert.equal(countTasksDueWeekend(tasks, today), 2);
    assert.equal(countTasksDueWeekend([], today), 0);
  });
  it("zählt bei ungültigem Datum ehrlich nichts", () => {
    assert.equal(countTasksDueWeekend(tasks, "kein-datum"), 0);
  });
});

describe("countOpenTasksWithDue (Alo 1.324)", () => {
  it("zählt offene Aufgaben mit echter Fälligkeit", () => {
    assert.equal(countOpenTasksWithDue(tasks), 5);
    assert.equal(countOpenTasksWithDue([]), 0);
  });
});

describe("doneTimesToday (Alo 1.325)", () => {
  it("nennt echte lokale Uhrzeiten aufsteigend und benennt den Rest", () => {
    assert.deepEqual(doneTimesToday(tasks, today), {
      times: ["08:05", "09:15", "14:40"],
      hidden: 1,
    });
  });
  it("zählt ohne echte Stempel oder an anderem Tag ehrlich nichts", () => {
    assert.deepEqual(doneTimesToday([], today), { times: [], hidden: 0 });
    const otherDay: DashboardTask[] = [
      { id: "x", title: "X", done: true, createdAt: "2026-12-01", doneAt: "2026-12-08T10:00:00" },
    ];
    assert.deepEqual(doneTimesToday(otherDay, today), { times: [], hidden: 0 });
  });
});

describe("countDuplicateTaskTitles (Alo 1.326)", () => {
  it("zählt offene Aufgaben mit doppeltem Titel ehrlich", () => {
    const dupes: DashboardTask[] = [
      { id: "1", title: "Mathe", done: false, createdAt: "2026-12-01" },
      { id: "2", title: "Mathe", done: false, createdAt: "2026-12-01" },
      { id: "3", title: "Mathe", done: true, createdAt: "2026-12-01" },
      { id: "4", title: "Sport", done: false, createdAt: "2026-12-01" },
    ];
    assert.equal(countDuplicateTaskTitles(dupes), 2);
    assert.equal(countDuplicateTaskTitles(tasks), 0);
  });
});

describe("Widget-Verdrahtung (Alo 1.323–1.326)", () => {
  it("zeigt Wochenende, Abdeckung, Uhrzeiten und Duplikat-Hinweis", () => {
    assert.match(cardSource, /am Wochenende\s+fällig/);
    assert.match(cardSource, /eine\s*\n?\s*Fälligkeit/);
    assert.match(cardSource, /Heute erledigt:/);
    assert.match(cardSource, /denselben\s+Titel/);
    assert.match(cardSource, /doneTimesToday\(tasks, today\)/);
  });
});
