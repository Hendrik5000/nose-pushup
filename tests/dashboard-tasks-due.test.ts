import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  addTask,
  countTasksDue,
  normalizeTask,
  parseTasks,
  type DashboardTask,
} from "../src/lib/tasks";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.276: Fälligkeitsdatum wird ehrlich normalisiert — ungültige Angaben verworfen", () => {
  const ok = normalizeTask({ title: "Hausaufgabe", due: "2026-12-24" });
  assert.ok(ok);
  assert.equal(ok!.due, "2026-12-24");

  // Ungültige Formate werden verworfen statt geraten
  assert.equal(normalizeTask({ title: "X", due: "24.12.2026" })!.due, undefined);
  assert.equal(normalizeTask({ title: "X", due: "2026-13-40" })!.due, undefined);
  assert.equal(normalizeTask({ title: "X", due: "irgendwann" })!.due, undefined);
  assert.equal(normalizeTask({ title: "X", due: "" })!.due, undefined);
  assert.equal(normalizeTask({ title: "X" })!.due, undefined);

  // addTask reicht das optionale Datum ehrlich durch
  const { task } = addTask([], { title: "Mit Datum", due: "2027-01-05" });
  assert.equal(task!.due, "2027-01-05");
});

test("Alo 1.276: countTasksDue zählt echt — erledigte Aufgaben zählen nicht als fällig", () => {
  const tasks: DashboardTask[] = parseTasks([
    { id: "task-due-1", title: "Heute fällig", due: "2026-12-09" },
    { id: "task-due-2", title: "Überfällig", due: "2026-12-01" },
    { id: "task-due-3", title: "Zukunft", due: "2027-03-01" },
    { id: "task-done", title: "Heute fällig, aber erledigt", due: "2026-12-09", done: true },
    { id: "task-plain", title: "Ohne Datum" },
  ]);
  assert.deepEqual(countTasksDue(tasks, "2026-12-09"), { dueToday: 1, overdue: 1 });
  assert.deepEqual(countTasksDue([], "2026-12-09"), { dueToday: 0, overdue: 0 });
  // Grenze: due > heute ist weder heute fällig noch überfällig
  assert.deepEqual(countTasksDue(tasks, "2026-11-30"), { dueToday: 0, overdue: 0 });
});

test("Alo 1.276: Verdrahtung — Fälligkeit in beiden Widgets, ehrliche Anzeige statt Schätzung", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  const week = read("src/components/DashboardWeekCard.tsx");

  // Aufgaben-Widget: optionales Datumsfeld + gemeinsames Label aus der Lib
  // (seit Alo 1.322 erzeugt dueLabelForTask die ehrliche Markierung zentral).
  const lib = read("src/lib/tasks.ts");
  assert.match(card, /type="date"/);
  assert.match(card, /Fällig am \(optional\)/);
  assert.match(card, /dueLabelForTask\(task, today\)/);
  assert.match(lib, /Überfällig seit/);
  assert.match(lib, /Heute fällig/);
  assert.match(card, /addTask\(tasks, \{ title, due: due \|\| undefined \}\)/);
  assert.match(lib, /function formatDueShort/);

  // Wochenblick: ehrliche Zählung mit countTasksDue, nur sichtbar wenn > 0
  assert.match(week, /countTasksDue\(tasks, today\)/);
  assert.match(week, /überfällig/);
  assert.match(week, /heute fällig/);
  assert.match(week, /loaded && due\.overdue > 0 && \(/);
  assert.match(week, /\{due\.overdue\} überfällig/);
  assert.match(week, /border-destructive\/30 bg-destructive\/10 .*text-destructive/);
  assert.match(week, /flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1/);
  assert.match(week, /\{due\.dueToday > 0 && \(/);
  assert.doesNotMatch(week, /\(due\.dueToday > 0 \|\| due\.overdue > 0\)/);
});
