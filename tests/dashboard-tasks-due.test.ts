import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  addTask,
  countTasksDue,
  dueDayChips,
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

test("Alo 1.345: dueDayChips zeigt offene Aufgaben nur heute bis einschließlich Tag 6", () => {
  const tasks: DashboardTask[] = parseTasks([
    { id: "task-open-today-1", title: "Heute 1", due: "2026-12-09" },
    { id: "task-open-today-2", title: "Heute 2", due: "2026-12-09" },
    { id: "task-open-tomorrow", title: "Morgen", due: "2026-12-10" },
    { id: "task-open-last-day", title: "Letzter Tag", due: "2026-12-15" },
    { id: "task-open-outside", title: "Außerhalb", due: "2026-12-16" },
    { id: "task-open-overdue", title: "Überfällig", due: "2026-12-08" },
    { id: "task-done-due", title: "Erledigt", due: "2026-12-10", done: true },
    { id: "task-undated", title: "Ohne Datum" },
    { id: "task-invalid-date", title: "Ungültig", due: "2026-12-32" },
  ]);
  const chips = dueDayChips(tasks, "2026-12-09");

  assert.equal(chips.length, 7);
  assert.equal(chips[0]?.label, "Mi 9.12.");
  assert.deepEqual(
    chips.map(({ day, count, isToday }) => [day, count, isToday]),
    [
      ["2026-12-09", 2, true],
      ["2026-12-10", 1, false],
      ["2026-12-11", 0, false],
      ["2026-12-12", 0, false],
      ["2026-12-13", 0, false],
      ["2026-12-14", 0, false],
      ["2026-12-15", 1, false],
    ],
  );
});

test("Alo 1.345: dueDayChips behandelt Monatswechsel, Schaltjahr und ungültige Tage ehrlich", () => {
  assert.deepEqual(
    dueDayChips([], "2026-12-30").map((chip) => chip.day),
    [
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
    ],
  );
  assert.deepEqual(
    dueDayChips([], "2024-02-27").map((chip) => chip.day),
    [
      "2024-02-27",
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
      "2024-03-02",
      "2024-03-03",
      "2024-03-04",
    ],
  );
  assert.deepEqual(
    dueDayChips([], "2026-03-07").map((chip) => chip.day),
    [
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      "2026-03-10",
      "2026-03-11",
      "2026-03-12",
      "2026-03-13",
    ],
  );
  assert.deepEqual(dueDayChips([], "2026-02-30"), []);
  assert.deepEqual(dueDayChips([], ""), []);
});

test("Alo 1.345: Fälligkeitsfenster aktualisiert sich nach Mitternacht und bei Rückkehr", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  assert.match(card, /nextMidnight\.setHours\(24, 0, 0, 0\)/);
  assert.match(card, /window\.setTimeout\(/);
  assert.match(card, /window\.addEventListener\("focus", refreshLocalDay\)/);
  assert.match(card, /document\.addEventListener\("visibilitychange", refreshLocalDay\)/);
  assert.match(card, /document\.visibilityState === "hidden"/);
  assert.match(card, /window\.removeEventListener\("focus", refreshLocalDay\)/);
  assert.match(card, /document\.removeEventListener\("visibilitychange", refreshLocalDay\)/);
  assert.match(card, /window\.clearTimeout\(midnightTimer\)/);
});

test("Alo 1.345: Fälligkeitsverteilung sitzt zugänglich in der bestehenden Aufgabenkarte", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  assert.match(card, /dueDayChips\(tasks, today\)/);
  assert.match(card, /dueChipsTotal > 0/);
  assert.match(card, /aria-label="Fälligkeiten in den nächsten 7 Tagen"/);
  assert.match(card, /Fällig · nächste 7 Tage/);
  assert.match(card, /grid grid-cols-7 gap-1\.5/);
  assert.match(card, /chip\.isToday \? "bg-primary" : "bg-chart-accent"/);
  assert.match(
    card,
    /className="sr-only">\s*\{chip\.label\}: \{chip\.count\} \{taskLabel\} fällig/s,
  );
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
