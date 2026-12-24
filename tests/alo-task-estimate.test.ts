import assert from "node:assert/strict";
import test from "node:test";
import {
  matchesTaskTime,
  parseTaskEstimate,
  patchTaskEstimate,
  taskEstimateMinutes,
} from "../src/lib/alo-task-estimate";
import type { AloRecord } from "../src/lib/alo-store";

const base: AloRecord = {
  id: "task-1",
  kind: "task",
  body: {
    title: "Plan",
    due: "2026-12-24T12:00:00Z",
    reminder: "2026-12-24T10:00:00Z",
    done: false,
    taskChecklist: { steps: [] },
  },
  revision: 0,
  dirty: false,
  deleted: false,
  updatedAt: "2026-12-23T12:00:00Z",
};

test("estimate is optional integer minutes and cannot silently turn invalid text into a value", () => {
  assert.equal(parseTaskEstimate(""), null);
  assert.equal(parseTaskEstimate("20"), 20);
  assert.equal(parseTaskEstimate("1440"), 1440);
  for (const input of ["0", "-1", "1.5", "1441", "1e2", "50000", "NaN"])
    assert.equal(parseTaskEstimate(input), undefined);
  assert.equal(taskEstimateMinutes({ estimateMinutes: "20" }), null);
  assert.equal(taskEstimateMinutes({ estimateMinutes: Infinity }), null);
});
test("editing only estimate leaves due, reminder, checklist and completion intact; stale edit rejected", () => {
  const update = patchTaskEstimate(base.body, null, 20)!;
  assert.deepEqual(update, { ...base.body, estimateMinutes: 20 });
  assert.equal(patchTaskEstimate(update, null, 30), null);
  assert.equal(patchTaskEstimate(update, 20, 0), null);
  assert.deepEqual(patchTaskEstimate(update, 20, null), base.body);
  const remote = { ...update, title: "Updated title" };
  assert.deepEqual(patchTaskEstimate(remote, 20, 30), { ...remote, estimateMinutes: 30 });
});
test("time filter excludes longer, unknown, done and deleted tasks but all mode preserves visibility", () => {
  const task = (estimateMinutes: unknown, done = false, deleted = false) => ({
    ...base,
    deleted,
    body: { ...base.body, estimateMinutes, done },
  });
  assert.equal(matchesTaskTime(task(20), 20), true);
  assert.equal(matchesTaskTime(task(5), 20), true);
  for (const record of [
    task(21),
    task(undefined),
    task("10"),
    task(0),
    task(10, true),
    task(10, false, true),
  ])
    assert.equal(matchesTaskTime(record, 20), false);
  assert.equal(matchesTaskTime(task(undefined), null), true);
  assert.equal(matchesTaskTime(task(30), null), true);
});
