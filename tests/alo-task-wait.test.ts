import test from "node:test";
import assert from "node:assert/strict";
import { isTaskWaiting, patchTaskWait, taskWait } from "../src/lib/alo-task-wait";

test("waiting differs from completion and does not invent a wait for malformed values", () => {
  for (const waitUntil of [
    null,
    3,
    "",
    "2026-02-29",
    "2026-13-01",
    "2026-1-01",
    "2026-12-24T00:00:00Z",
  ])
    assert.equal(taskWait({ waitUntil }), null);
  assert.equal(isTaskWaiting({ waitUntil: "manual", done: false }, "2026-12-23"), true);
  assert.equal(isTaskWaiting({ waitUntil: "manual", done: true }, "2026-12-23"), false);
  assert.equal(isTaskWaiting({ waitUntil: "2026-12-24" }, "2026-12-23"), true);
  assert.equal(isTaskWaiting({ waitUntil: "2026-12-24" }, "2026-12-24"), false);
  assert.equal(isTaskWaiting({ waitUntil: "2026-12-24" }, "2026-12-25"), false);
});

test("valid wait is field-only and can be lifted early", () => {
  const body = {
    title: "Test",
    done: false,
    due: "2026-12-24T10:00:00Z",
    reminder: "original",
    estimateMinutes: 10,
    taskChecklist: { steps: [] },
  };
  const expected = { ...body, waitUntil: "2026-12-24" };
  assert.deepEqual(patchTaskWait(body, null, "2026-12-24", "2026-12-23"), expected);
  assert.deepEqual(patchTaskWait(expected, "2026-12-24", null, "2026-12-23"), body);
  assert.deepEqual(patchTaskWait(body, null, "manual", "2026-12-23"), {
    ...body,
    waitUntil: "manual",
  });
});

test("reject completed, stale, today, past and invalid wait edits", () => {
  assert.equal(patchTaskWait({ done: true }, null, "manual", "2026-12-23"), null);
  assert.equal(patchTaskWait({ waitUntil: "manual" }, null, null, "2026-12-23"), null);
  for (const value of ["2026-12-23", "2026-12-22", "2027-02-30", "tomorrow"])
    assert.equal(patchTaskWait({}, null, value, "2026-12-23"), null);
});
