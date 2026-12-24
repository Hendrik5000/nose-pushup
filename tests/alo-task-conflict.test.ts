import test from "node:test";
import assert from "node:assert/strict";
import type { AloRecord } from "../src/lib/alo-store";
import {
  taskConflictFingerprint,
  taskVersionSummary,
  unchangedTaskConflict,
} from "../src/lib/alo-task-conflict";
import { dueTaskNotifications } from "../src/lib/task-notifications";
const record: AloRecord = {
  id: "a",
  kind: "task",
  body: { title: "Lokal", due: "2026-12-23T12:00:00.000Z" },
  revision: 1,
  deleted: false,
  dirty: true,
  updatedAt: "2026-12-23T12:00:00Z",
  conflict: {
    body: { title: "Remote", done: true },
    revision: 2,
    deleted: false,
    updatedAt: "2026-12-23T12:01:00Z",
  },
};
test("only exact task conflict may be resolved after choice, mismatched and ambiguous records rejected", () => {
  const fingerprint = taskConflictFingerprint(record);
  assert.ok(fingerprint);
  assert.deepEqual(unchangedTaskConflict([record], "a", fingerprint), record);
  assert.equal(unchangedTaskConflict([record, record], "a", fingerprint), null);
  assert.equal(
    unchangedTaskConflict([{ ...record, body: { title: "changed" } }], "a", fingerprint),
    null,
  );
  assert.equal(
    unchangedTaskConflict(
      [
        {
          ...record,
          conflict: {
            ...(record.conflict ?? { body: {}, revision: 0, deleted: false, updatedAt: "" }),
            revision: 3,
          },
        },
      ],
      "a",
      fingerprint,
    ),
    null,
  );
  assert.equal(unchangedTaskConflict([{ ...record, conflict: undefined }], "a", fingerprint), null);
  assert.equal(unchangedTaskConflict([{ ...record, kind: "note" }], "a", fingerprint), null);
  assert.equal(unchangedTaskConflict([{ ...record, deleted: true }], "a", fingerprint), null);
});
test("local and cloud version are clearly distinguished including deletion and invalid dates", () => {
  assert.equal(taskVersionSummary(record.body, false).title, "Lokal");
  assert.equal(taskVersionSummary(record.conflict?.body ?? {}, false).state, "Erledigt");
  assert.equal(taskVersionSummary(record.body, true).due, null);
  assert.equal(taskVersionSummary({ title: "Bad", due: "invalid" }, false).due, null);
});
test("conflicted task reminders are not eligible or marked delivered while conflict is unresolved", () => {
  const now = Date.parse("2026-12-23T12:00:00.000Z");
  assert.deepEqual(dueTaskNotifications([record], now, new Set()), []);
  assert.equal(
    dueTaskNotifications([{ ...record, conflict: undefined }], now, new Set()).length,
    1,
  );
});
