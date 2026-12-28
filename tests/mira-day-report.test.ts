import assert from "node:assert/strict";
import test from "node:test";
import { buildMiraDayReport, parseMiraDayCommand } from "../src/lib/mira-day-report.ts";
import { parseLocalMiraEntry, validateMiraActionCard } from "../src/lib/mira-action-cards.ts";
import type { AloRecord } from "../src/lib/alo-store.ts";
const row = (
  id: string,
  body: Record<string, unknown>,
  extra: Partial<AloRecord> = {},
): AloRecord => ({
  id,
  kind: "task",
  body,
  updatedAt: "2026-12-28T07:00:00.000Z",
  revision: 0,
  dirty: false,
  deleted: false,
  ...extra,
});
test("private report command uses explicit schema and unknown source differs from empty", () => {
  assert.equal(parseMiraDayCommand("Mein Morgenbericht"), "morning");
  assert.equal(parseMiraDayCommand("Was ist ein Abendbericht?"), null);
  const card = parseLocalMiraEntry("Tagesplan");
  assert.equal(card?.type, "showDayReport");
  assert.deepEqual(validateMiraActionCard(card), card);
  assert.equal(validateMiraActionCard({ ...card, tasks: [1] }), null);
  assert.equal(buildMiraDayReport("2026-12-28", null, null).tasksAvailable, false);
  assert.equal(buildMiraDayReport("2026-12-28", [], []).tasksAvailable, true);
});
test("morning and evening report distinguish due, completed, waiting and unknown", () => {
  const report = buildMiraDayReport(
    "2026-12-28",
    [
      { id: "event", title: "Training", date: "2026-12-28", time: "16:00", category: "training" },
      { id: "tomorrow", title: "später", date: "2026-12-29", time: "17:00" },
    ],
    [
      row("due", { title: "Heute", due: "2026-12-28" }),
      row("overdue", { title: "Gestern", due: "2026-12-27", waitUntil: "2027-01-01" }),
      row("future", { due: "2026-12-29" }),
      row("undated", { title: "Ohne Datum" }),
      row("done", {
        title: "Fertig",
        done: true,
        taskCompletedAt: new Date(2026, 11, 28, 12).toISOString(),
      }),
      row("unknown", { done: true }),
      row("old", { done: true, taskCompletedAt: new Date(2026, 11, 27, 12).toISOString() }),
      row("deleted", { due: "2026-12-28" }, { deleted: true }),
    ],
  );
  assert.deepEqual(
    report.entries.map((e) => e.id),
    ["event"],
  );
  assert.deepEqual(
    report.due.map((e) => e.id),
    ["overdue", "due"],
  );
  assert.equal(report.due[0].waiting, true);
  assert.deepEqual(
    report.completed.map((e) => e.id),
    ["done"],
  );
  assert.deepEqual(
    report.undated.map((e) => e.id),
    ["undated"],
  );
  assert.equal(report.unknownCompletion, 1);
});
