import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  countTasksDueTomorrow,
  dueGroups,
  dueTodayTitles,
  type DashboardTask,
} from "../src/lib/tasks";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

const today = "2026-12-09";
const tomorrow = "2026-12-10";

const tasks: DashboardTask[] = [
  { id: "a", title: "Mathe", done: false, createdAt: "2026-12-01", due: "2026-12-08" },
  { id: "b", title: "Englisch", done: false, createdAt: "2026-12-01", due: today },
  { id: "c", title: "Sport", done: false, createdAt: "2026-12-01", due: today },
  { id: "d", title: "Physik", done: false, createdAt: "2026-12-01", due: today },
  { id: "e", title: "Bio", done: false, createdAt: "2026-12-01", due: today },
  { id: "f", title: "Kunst", done: false, createdAt: "2026-12-01", due: tomorrow },
  { id: "g", title: "Laufen", done: false, createdAt: "2026-12-01", due: "2026-12-15" },
  { id: "h", title: "Lesen", done: false, createdAt: "2026-12-01" },
  {
    id: "i",
    title: "Alt",
    done: true,
    createdAt: "2026-12-01",
    due: today,
    doneAt: "2026-12-09T10:00:00.000Z",
  },
];

describe("countTasksDueTomorrow (Alo 1.317)", () => {
  it("zählt nur offene Aufgaben mit Fälligkeit morgen", () => {
    assert.equal(countTasksDueTomorrow(tasks, today), 1);
    assert.equal(countTasksDueTomorrow([], today), 0);
  });
  it("zählt bei ungültigem today ehrlich 0", () => {
    assert.equal(countTasksDueTomorrow(tasks, ""), 0);
    assert.equal(countTasksDueTomorrow(tasks, "2026-13-40"), 0);
  });
});

describe("dueTodayTitles (Alo 1.318)", () => {
  it("nennt echte Titel bis zum Limit und benennt den Rest ehrlich", () => {
    assert.deepEqual(dueTodayTitles(tasks, today), {
      titles: ["Englisch", "Sport", "Physik"],
      hidden: 1,
    });
    assert.deepEqual(dueTodayTitles(tasks, today, 10), {
      titles: ["Englisch", "Sport", "Physik", "Bio"],
      hidden: 0,
    });
  });
});

describe("dueGroups (Alo 1.319)", () => {
  it("verteilt alle offenen Aufgaben ehrlich auf echte Gruppen", () => {
    assert.deepEqual(dueGroups(tasks, today), {
      overdue: 1,
      today: 4,
      tomorrow: 1,
      later: 1,
      none: 1,
    });
  });
  it("liefert bei ungültigem today ehrliche Nullen", () => {
    assert.deepEqual(dueGroups(tasks, "kein-datum"), {
      overdue: 0,
      today: 0,
      tomorrow: 0,
      later: 0,
      none: 0,
    });
  });
});

describe("Widget-Verdrahtung (Alo 1.317–1.319)", () => {
  it("zeigt Morgen-Zähler, Heute-Titel und Verteilungszeile", () => {
    assert.match(cardSource, /morgen fällig/);
    assert.match(cardSource, /Heute fällig:/);
    assert.match(cardSource, /dueTodayList\.hidden/);
    assert.match(cardSource, /Verteilung:/);
    assert.match(cardSource, /dueGroups\(tasks, today\)/);
  });
});
