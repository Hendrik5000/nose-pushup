import test from "node:test";
import assert from "node:assert/strict";
import {
  patchTaskReminder,
  readTaskReminder,
  reminderFingerprint,
  taskReminderTime,
  parseLocalReminder,
  localReminderInput,
  reminderDeviceMessage,
} from "../src/lib/alo-task-reminder";

test("legacy default, explicit off, missing due and invalid explicit values", () => {
  const due = "2026-12-24T12:00:00.000Z";
  assert.deepEqual(readTaskReminder({}), { mode: "due" });
  assert.equal(taskReminderTime({ due }), Date.parse(due));
  assert.equal(taskReminderTime({}), null);
  assert.equal(taskReminderTime({ due, notificationReminder: "off" }), null);
  assert.equal(taskReminderTime({ due, notificationReminder: null }), null);
  assert.equal(taskReminderTime({ notificationReminder: due }), Date.parse(due));
});
test("editing only the reminder preserves the due date and other data", () => {
  const body = {
    due: "2026-12-24T12:00:00.000Z",
    waitUntil: "manual",
    estimateMinutes: 10,
    taskChecklist: { steps: [] },
    done: false,
  };
  const next = "2026-12-24T10:00:00.000Z";
  const updated = patchTaskReminder(
    body,
    reminderFingerprint(body),
    next,
    Date.parse("2026-12-23T12:00:00Z"),
  )!;
  assert.deepEqual(updated, { ...body, notificationReminder: next });
  assert.deepEqual(patchTaskReminder(updated, reminderFingerprint(updated), null, 0), body);
  assert.deepEqual(patchTaskReminder(body, reminderFingerprint(body), "off", 0), {
    ...body,
    notificationReminder: "off",
  });
});
test("rejects stale changes, completed tasks, bad timestamps and past or equal times", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const body = { notificationReminder: "off" };
  assert.equal(patchTaskReminder(body, "undefined", null, now), null);
  assert.equal(patchTaskReminder({ done: true }, "undefined", "off", now), null);
  for (const time of [
    "2026-12-23T12:00:00.000Z",
    "2026-12-22T11:00:00.000Z",
    "2026-12-25",
    "2026-02-31T12:00:00.000Z",
  ])
    assert.equal(patchTaskReminder(body, reminderFingerprint(body), time, now), null);
});
test("local input round trip rejects imaginary calendar dates", () => {
  const local = "2026-12-24T10:15";
  assert.equal(localReminderInput(parseLocalReminder(local)!), local);
  for (const value of ["2026-02-31T10:15", "2026-12-24T25:00", "2026-11-31T10:15", "bad"])
    assert.equal(parseLocalReminder(value), null);
  assert.match(reminderDeviceMessage("enabled"), /geöffnet/);
  assert.match(reminderDeviceMessage("denied"), /blockiert/);
  assert.match(reminderDeviceMessage("default"), /nicht freigegeben/);
});
