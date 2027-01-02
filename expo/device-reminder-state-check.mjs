import assert from "node:assert/strict";
import {
  normalizeDeviceReminder,
  deviceReminderActions,
  reminderTimeText,
  REMINDER_MINUTES,
} from "./device-reminder-state.js";
assert.deepEqual(REMINDER_MINUTES, [15, 30, 60]);
const idle = { status: "idle", remainingMs: 0, deliveryBlocked: false };
assert.deepEqual(normalizeDeviceReminder(idle), idle);
assert.deepEqual(deviceReminderActions("idle"), { schedule: true, cancel: false });
assert.deepEqual(deviceReminderActions("pending"), { schedule: false, cancel: true });
for (const status of ["permission", "disabled", "channel-disabled", "unsupported", "failed", null])
  assert.deepEqual(deviceReminderActions(status), { schedule: false, cancel: false });
const pending = { status: "pending", remainingMs: 900001, deliveryBlocked: true };
assert.deepEqual(normalizeDeviceReminder(pending), pending);
assert(reminderTimeText(900001).includes("16 Min."));
assert(reminderTimeText(0).includes("Fällig"));
for (const bad of [
  null,
  {},
  { ...idle, status: "__proto__" },
  { ...idle, remainingMs: 1 },
  { ...idle, deliveryBlocked: true },
  { ...pending, remainingMs: 3600001 },
  { ...pending, remainingMs: NaN },
  { ...pending, deliveryBlocked: "true" },
])
  assert.equal(normalizeDeviceReminder(bad).status, "failed");
console.log(
  "Device reminder status/actions, exact allowlisted presets and malformed results passed",
);
