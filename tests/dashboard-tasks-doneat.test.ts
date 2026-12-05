import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { countTasksDoneOn, parseTasks, removeDoneTasks, toggleTask } from "../src/lib/tasks";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.277: toggleTask setzt beim Abhaken einen echten Zeitstempel — und entfernt ihn beim Wiederöffnen", () => {
  const base = parseTasks([{ id: "task-da-1", title: "Aufgabe" }]);
  const before = new Date().getTime() - 1000;

  const done = toggleTask(base, "task-da-1");
  const stamped = done.find((t) => t.id === "task-da-1")!;
  assert.equal(stamped.done, true);
  assert.ok(typeof stamped.doneAt === "string");
  assert.ok(new Date(stamped.doneAt!).getTime() >= before, "doneAt ist die echte aktuelle Zeit");
  assert.equal(base[0]!.doneAt, undefined, "Original unverändert");

  // Wieder öffnen: Merkmal wird ehrlich entfernt, nicht mitgeschleppt
  const reopened = toggleTask(done, "task-da-1").find((t) => t.id === "task-da-1")!;
  assert.equal(reopened.done, false);
  assert.equal(reopened.doneAt, undefined);

  // Fremde Einträge bleiben unangetastet
  const two = parseTasks([
    { id: "task-da-2", title: "A" },
    { id: "task-da-3", title: "B", done: true, doneAt: "2026-01-02T10:00:00.000Z" },
  ]);
  const untouched = toggleTask(two, "task-da-2").find((t) => t.id === "task-da-3")!;
  assert.equal(untouched.doneAt, "2026-01-02T10:00:00.000Z");
});

test("Alo 1.277: countTasksDoneOn zählt nur echte doneAt-Zeitstempel des Tages", () => {
  const tasks = parseTasks([
    { id: "task-on-1", title: "Heute erledigt", done: true, doneAt: "2026-12-09T18:30:00.000Z" },
    { id: "task-on-2", title: "An anderem Tag", done: true, doneAt: "2026-12-08T18:30:00.000Z" },
    { id: "task-on-3", title: "Erledigt ohne Zeitstempel", done: true },
    { id: "task-on-4", title: "Offen" },
  ]);
  assert.equal(countTasksDoneOn(tasks, "2026-12-09"), 1);
  assert.equal(countTasksDoneOn(tasks, "2026-12-08"), 1);
  assert.equal(countTasksDoneOn([], "2026-12-09"), 0);
});

test("Alo 1.277: removeDoneTasks entfernt nur Erledigtes — offene bleiben unangetastet", () => {
  const tasks = parseTasks([
    { id: "task-rd-1", title: "Offen 1" },
    { id: "task-rd-2", title: "Fertig", done: true, doneAt: "2026-12-09T09:00:00.000Z" },
    { id: "task-rd-3", title: "Offen 2" },
  ]);
  const cleaned = removeDoneTasks(tasks);
  assert.deepEqual(
    cleaned.map((t) => t.title),
    ["Offen 1", "Offen 2"],
  );
  assert.deepEqual(removeDoneTasks([]), []);
});

test("Alo 1.277: Verdrahtung — Aufräum-Aktion, Heute-erledigt-Zählung und datierte Wochenlabels", () => {
  const card = read("src/components/DashboardTasksCard.tsx");
  const week = read("src/components/DashboardWeekCard.tsx");
  const timetable = read("src/lib/timetable.ts");

  // Aufräumen ist echt verdrahtet und benennt die Anzahl
  assert.match(card, /removeDoneTasks\(tasks\)/);
  assert.match(card, /Erledigte aufräumen \(\{done\}\)/);
  assert.match(card, /erledigte Aufgaben aus der Liste entfernen/);

  // Wochenblick: echte Heute-erledigt-Zählung
  assert.match(week, /countTasksDoneOn\(tasks, today\)/);
  assert.match(week, /Heute erledigt:/);

  // Wochentagslabels im Wochenblick tragen ihr echtes Datum
  assert.match(
    timetable,
    /\$\{TIMETABLE_DAYS\[entry\.day\]\} · \$\{date\.getDate\(\)\}\.\$\{date\.getMonth\(\) \+ 1\}\./,
  );
});
