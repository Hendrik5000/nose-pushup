import test from "node:test";
import assert from "node:assert/strict";
import type { AloRecord, AloBody } from "../src/lib/alo-store";
import {
  canLinkTask,
  dependencyOptions,
  patchTaskDependency,
  resolveTaskDependency,
  taskDependency,
} from "../src/lib/alo-task-dependency";
function task(id: string, body: AloBody = {}, extra: Partial<AloRecord> = {}): AloRecord {
  return {
    id,
    kind: "task",
    body,
    dirty: true,
    deleted: false,
    revision: 1,
    updatedAt: "2026-12-23T12:00:00Z",
    ...extra,
  };
}
test("reference resolves exact own task, not title or non-task", () => {
  const rows = [
    task("a", { title: "Gleich" }),
    task("b", { title: "Gleich" }),
    task("c", { title: "Gleich" }, { kind: "note" }),
    task("d", {}, { deleted: true }),
  ];
  assert.equal(resolveTaskDependency(rows, "b")?.id, "b");
  assert.equal(resolveTaskDependency(rows, "Gleich"), null);
  assert.equal(resolveTaskDependency(rows, "c"), null);
  assert.equal(resolveTaskDependency(rows, "d"), null);
  assert.equal(resolveTaskDependency([...rows, task("b")], "b"), null);
  assert.equal(
    resolveTaskDependency(
      [task("b", {}, { conflict: { body: {}, revision: 2, deleted: false, updatedAt: "1" } })],
      "b",
    ),
    null,
  );
  assert.equal(taskDependency({ blockedByTaskId: 3 }), null);
});
test("no self, circular or unavailable chains; other chains remain possible", () => {
  const rows = [
    task("a"),
    task("b", { blockedByTaskId: "c" }),
    task("c", { blockedByTaskId: "a" }),
    task("d", { blockedByTaskId: "e" }),
    task("e", { blockedByTaskId: "d" }),
    task("f"),
    task("g", { blockedByTaskId: "gone" }),
  ];
  for (const target of ["a", "b", "c", "d", "e", "g", "gone"])
    assert.equal(canLinkTask(rows, "a", target), false, target);
  assert.equal(canLinkTask(rows, "a", "f"), true);
  assert.deepEqual(
    dependencyOptions(rows, "a").map((x) => x.id),
    ["f"],
  );
});
test("only metadata changes; stale edits rejected; broken reference can be removed or replaced", () => {
  const body = {
    title: "Test",
    done: false,
    waitUntil: "manual",
    due: "tomorrow",
    reminder: "original",
    estimateMinutes: 10,
    taskChecklist: { steps: [] },
  };
  const rows = [task("a", body), task("b")];
  const next = patchTaskDependency(rows, "a", null, "b");
  assert.deepEqual(next, { ...body, blockedByTaskId: "b" });
  assert.deepEqual(rows[0].body, body);
  const linked = [task("a", { ...body, blockedByTaskId: "gone" }), task("b")];
  assert.equal(patchTaskDependency(linked, "a", null, "b"), null);
  assert.deepEqual(patchTaskDependency(linked, "a", "gone", null), body);
  assert.deepEqual(patchTaskDependency(linked, "a", "gone", "b"), next);
});
test("same-title tasks can be distinguished without exposing unrelated task IDs", () => {
  const rows = [
    task("a"),
    task("b", { title: "Gleich" }),
    task("c", { title: "Gleich" }),
    task("d", { title: "Gleich" }, { deleted: true }),
  ];
  assert.deepEqual(dependencyOptions(rows, "a"), [
    { id: "b", label: "Gleich (1/2)" },
    { id: "c", label: "Gleich (2/2)" },
  ]);
});
