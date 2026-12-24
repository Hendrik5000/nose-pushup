import test from "node:test";
import assert from "node:assert/strict";
import type { AloBody, AloRecord } from "../src/lib/alo-store";
import {
  matchesCompletionFilter,
  patchTaskCompletion,
  taskCompletionAt,
  taskCompletionLabel,
} from "../src/lib/alo-task-completion";
const row = (id: string, body: AloBody): AloRecord => ({
  id,
  kind: "task",
  body,
  dirty: false,
  deleted: false,
  revision: 1,
  updatedAt: "2026-12-23T12:00:00Z",
});
test("record a new completion, clear waiting and retain separate task metadata", () => {
  const body = {
    title: "Aufgabe",
    done: false,
    waitUntil: "manual",
    due: "later",
    notificationReminder: "off",
    taskPriority: "high",
    estimateMinutes: 10,
    blockedByTaskId: "another",
    taskChecklist: { steps: [], nextId: null },
  };
  const now = Date.parse("2026-12-23T12:00:00Z");
  const next = patchTaskCompletion(body, false, true, now);
  const { waitUntil: _removed, ...rest } = body;
  assert.deepEqual(next, { ...rest, done: true, taskCompletedAt: "2026-12-23T12:00:00.000Z" });
  assert.equal(patchTaskCompletion(body, true, false, now), null);
  assert.equal(patchTaskCompletion(body, false, true, NaN), null);
  assert.equal(patchTaskCompletion(body, false, true, Number.MAX_SAFE_INTEGER), null);
  assert.ok(next);
  assert.equal(patchTaskCompletion(next, true, true, now + 1), null);
  const reopened = patchTaskCompletion(next, true, false, now + 1000);
  assert.deepEqual(reopened, { ...rest, done: false });
  assert.ok(reopened);
  assert.equal(
    taskCompletionAt(patchTaskCompletion(reopened, false, true, now + 2000) ?? {}),
    "2026-12-23T12:00:02.000Z",
  );
});
test("no historical timestamp invented; malformed completion and active old timestamp ignored", () => {
  const legacy = row("old", { done: true, due: "2026-12-23T12:00:00.000Z" });
  const now = Date.parse("2026-12-23T13:00:00Z");
  assert.equal(taskCompletionAt(legacy.body), null);
  assert.equal(taskCompletionLabel(legacy.body), "Erledigt · Datum unbekannt");
  assert.equal(matchesCompletionFilter(legacy, "completed", now), true);
  assert.equal(matchesCompletionFilter(legacy, "week", now), false);
  assert.equal(matchesCompletionFilter(legacy, "unknown", now), true);
  assert.equal(
    matchesCompletionFilter(row("bad", { done: true, taskCompletedAt: "bad" }), "unknown", now),
    true,
  );
  assert.equal(
    matchesCompletionFilter(
      row("open", { done: false, taskCompletedAt: "2026-12-23T12:00:00.000Z" }),
      "completed",
      now,
    ),
    false,
  );
});
test("today and Monday start follow device-local boundaries, not ISO day or updatedAt", () => {
  const now = new Date(2026, 11, 23, 12).getTime(); // Wednesday
  const completed = (date: Date) =>
    row("done", { done: true, taskCompletedAt: date.toISOString() });
  const sun = completed(new Date(2026, 11, 20, 23, 59));
  const mon = completed(new Date(2026, 11, 21, 0, 0));
  const tue = completed(new Date(2026, 11, 22, 23, 59));
  const wed = completed(new Date(2026, 11, 23, 0, 0));
  const later = completed(new Date(2026, 11, 23, 18, 0));
  assert.equal(matchesCompletionFilter(sun, "week", now), false);
  assert.equal(matchesCompletionFilter(mon, "week", now), true);
  assert.equal(matchesCompletionFilter(tue, "week", now), true);
  assert.equal(matchesCompletionFilter(tue, "today", now), false);
  assert.equal(matchesCompletionFilter(wed, "today", now), true);
  assert.equal(matchesCompletionFilter(later, "today", now), false);
  assert.equal(matchesCompletionFilter({ ...wed, deleted: true }, "week", now), false);
});
