import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { countTasksDoneSince, parseTasks } from "../src/lib/tasks";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.279: countTasksDoneSince zählt echt seit dem Zeitpunkt — inklusive Grenze", () => {
  const tasks = parseTasks([
    { id: "task-rv-1", title: "Vor 8 Tagen", done: true, doneAt: "2026-12-01T10:00:00.000Z" },
    {
      id: "task-rv-2",
      title: "Exakt an der Grenze",
      done: true,
      doneAt: "2026-12-02T10:00:00.000Z",
    },
    { id: "task-rv-3", title: "Vor 3 Tagen", done: true, doneAt: "2026-12-06T18:30:00.000Z" },
    { id: "task-rv-4", title: "Heute", done: true, doneAt: "2026-12-09T08:00:00.000Z" },
    { id: "task-rv-5", title: "Ohne Zeitstempel", done: true },
    { id: "task-rv-6", title: "Offen" },
  ]);

  // 7 Tage zurück vom 9.12. 12:00 → Grenze 2.12. 12:00
  assert.equal(countTasksDoneSince(tasks, "2026-12-02T12:00:00.000Z"), 2);
  // Grenze inklusive: 2.12. 10:00 zählt mit
  assert.equal(countTasksDoneSince(tasks, "2026-12-02T10:00:00.000Z"), 3);

  // Ehrliche Grenzfälle
  assert.equal(countTasksDoneSince(tasks, "2026-12-10T00:00:00.000Z"), 0);
  assert.equal(countTasksDoneSince([], "2026-12-02T00:00:00.000Z"), 0);
  assert.equal(
    countTasksDoneSince(tasks, "kein Datum"),
    0,
    "ungültiger Zeitpunkt zählt ehrlich null",
  );
});

test("Alo 1.279: Verdrahtung — 7-Tage-Rückblick im Wochenblick, echte Uhrzeit am erledigt-Merkmal", () => {
  const week = read("src/components/DashboardWeekCard.tsx");
  const card = read("src/components/DashboardTasksCard.tsx");

  // Wochenblick: ehrliche Rückblick-Zählung aus echten Zeitstempeln
  assert.match(week, /countTasksDoneSince\(tasks, since\)/);
  assert.match(week, /7 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(week, /In den letzten 7 Tagen erledigt:/);

  // Aufgaben-Widget: erledigt-Merkmal zeigt die echte lokale Uhrzeit, wenn
  // vorhanden (seit Alo 1.342 zentral in der Lib formatDoneTimeLocal).
  const lib = read("src/lib/tasks.ts");
  assert.match(card, /formatDoneTimeLocal\(task\.doneAt\)/);
  assert.match(lib, /function formatDoneTimeLocal/);
  assert.match(lib, /Number\.isNaN\(date\.getTime\(\)\)/);
});
