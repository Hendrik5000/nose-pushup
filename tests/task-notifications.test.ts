import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dueTaskNotifications,
  readDeliveredTaskNotifications,
  rememberDeliveredTaskNotifications,
  setTaskNotificationsEnabled,
  taskNotificationsEnabled,
  TASK_NOTIFICATION_URL,
  isTaskNotificationLocation,
} from "../src/lib/task-notifications.ts";

const now = Date.parse("2026-12-22T18:00:00Z");
const row = (id: string, delta: number, done = false, deleted = false) => ({
  id,
  kind: "task",
  deleted,
  body: { due: new Date(now + delta).toISOString(), done },
});
const storage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};
test("only recently due, incomplete tasks are selected and delivered keys deduplicate", () => {
  const due = dueTaskNotifications(
    [
      row("now", 0),
      row("past", -60000),
      row("future", 1),
      row("done", 0, true),
      row("deleted", 0, false, true),
      row("old", -86400001),
    ],
    now,
    new Set(),
  );
  assert.deepEqual(
    due.map((x) => x.key),
    ["past:" + (now - 60000), "now:" + now],
  );
  assert.deepEqual(dueTaskNotifications([row("now", 0)], now, new Set(due.map((x) => x.key))), []);
});
test("task preferences and notification delivery are private to each account", () => {
  const s = storage();
  setTaskNotificationsEnabled(s, "a", true);
  assert.equal(taskNotificationsEnabled(s, "a"), true);
  assert.equal(taskNotificationsEnabled(s, "b"), false);
  const due = dueTaskNotifications([row("x", 0)], now, new Set());
  rememberDeliveredTaskNotifications(s, "a", now, due);
  assert.equal(readDeliveredTaskNotifications(s, "a", now).size, 1);
  assert.equal(readDeliveredTaskNotifications(s, "b", now).size, 0);
  assert.equal(readDeliveredTaskNotifications(s, "a", now + 86400001).size, 0);
});
test("notification opens only the generic Mira task area, with no private IDs in the URL", () => {
  const target = new URL(TASK_NOTIFICATION_URL, "https://alo.example");
  assert.equal(target.search, "");
  assert.equal(isTaskNotificationLocation(target.pathname, target.hash), true);
  assert.equal(isTaskNotificationLocation("/postfach", target.hash), false);
  assert.equal(isTaskNotificationLocation("/ai", "#alo-aufgaben-123"), false);
});
