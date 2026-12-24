import test from "node:test";
import assert from "node:assert/strict";
import type { AloBody, AloRecord } from "../src/lib/alo-store";
import {
  compareTaskPriorities,
  patchTaskPriority,
  taskPriority,
  taskPriorityFingerprint,
  taskPriorityLabel,
} from "../src/lib/alo-task-priority";
import { priorityTasks } from "../src/lib/alo-ui";
const row = (id: string, body: AloBody = {}): AloRecord => ({
  id,
  body,
  kind: "task",
  deleted: false,
  dirty: true,
  revision: 1,
  updatedAt: "2026-12-23T12:00:00Z",
});
test("named priorities and legacy/malformed metadata", () => {
  assert.equal(taskPriority({}), "normal");
  for (const [value, label] of [
    ["high", "Hoch"],
    ["normal", "Normal"],
    ["low", "Niedrig"],
    ["bogus", "Unbekannt"],
  ])
    assert.equal(taskPriorityLabel({ taskPriority: value }), label);
});
test("priority edit preserves occurrence, due, reminder, checklist, and other metadata", () => {
  const current = {
    taskPriority: "high",
    due: "2026-12-24T11:00:00Z",
    notificationReminder: "off",
    waitUntil: "manual",
    estimateMinutes: 10,
    taskChecklist: { steps: [], nextId: null },
    blockedByTaskId: "another",
    done: false,
  };
  const next = patchTaskPriority(current, taskPriorityFingerprint(current), "low");
  assert.deepEqual(next, { ...current, taskPriority: "low" });
  assert.equal(current.taskPriority, "high");
  assert.equal(
    patchTaskPriority(current, taskPriorityFingerprint({ taskPriority: "low" }), "normal"),
    null,
  );
  const normal = patchTaskPriority(current, taskPriorityFingerprint(current), "normal");
  const { taskPriority: _removed, ...rest } = current;
  assert.deepEqual(normal, rest);
  assert.equal(
    patchTaskPriority({ ...current, done: true }, taskPriorityFingerprint(current), "low"),
    null,
  );
});
test("high before normal or unknown, low after; the same priority retains due-date order in recommendation", () => {
  const rows = [
    row("low", { taskPriority: "low", due: "2026-12-23T08:00:00Z" }),
    row("future", { due: "2026-12-24T08:00:00Z" }),
    row("early", { due: "2026-12-23T08:00:00Z" }),
    row("high", { taskPriority: "high" }),
    row("done", { taskPriority: "high", done: true }),
  ];
  assert.deepEqual(
    priorityTasks(rows, 4).map((x) => x.id),
    ["high", "early", "future", "low"],
  );
  assert.deepEqual(
    [...rows].sort(compareTaskPriorities).map((x) => x.id),
    ["high", "done", "future", "early", "low"],
  );
  assert.equal(compareTaskPriorities(row("x", { taskPriority: "bad" }), row("y")), 0);
});
