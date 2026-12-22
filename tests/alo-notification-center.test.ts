import assert from "node:assert/strict";
import { test } from "node:test";
import { filterAloNotifications, selectAloTaskReminders } from "../src/lib/alo-notification-center";
import type { AloRecord } from "../src/lib/alo-store";
import type { PostfachItem, PostfachKind } from "../src/lib/friends/postfach";

const now = Date.parse("2026-12-22T12:00:00Z");
const base = {
  fromUserId: null,
  refId: null,
  fromName: "Test",
  fromAvatarUrl: null,
  createdAt: new Date(now).toISOString(),
  readAt: null,
  resolvedAt: null,
  resolution: null,
  mode: null,
  durationS: null,
  targetReps: null,
  expiresAt: null,
  battleId: null,
  callKind: null,
  featureTitle: null,
  featureBody: null,
};
const item = (id: string, kind: PostfachKind, extra: Partial<PostfachItem> = {}): PostfachItem => ({
  ...base,
  id,
  kind,
  ...extra,
});
test("filters group real notifications, never invent a message or include expired invites as unread", () => {
  const items = [
    item("friend", "friend_request"),
    item("expired", "battle_invitation", { expiresAt: new Date(now - 1).toISOString() }),
    item("call", "missed_call"),
    item("update", "feature_release", { readAt: new Date(now).toISOString() }),
  ];
  assert.deepEqual(filterAloNotifications(items, "all", now), items);
  assert.deepEqual(
    filterAloNotifications(items, "unread", now).map((i) => i.id),
    ["friend", "call"],
  );
  assert.deepEqual(
    filterAloNotifications(items, "invites", now).map((i) => i.id),
    ["friend", "expired"],
  );
  assert.deepEqual(
    filterAloNotifications(items, "calls", now).map((i) => i.id),
    ["call"],
  );
  assert.deepEqual(
    filterAloNotifications(items, "updates", now).map((i) => i.id),
    ["update"],
  );
  assert.deepEqual(filterAloNotifications(items, "tasks", now), []);
});

test("task reminders are derived from real incomplete tasks, exclude invalid and future dates", () => {
  const task = (id: string, due: string, extra: Partial<AloRecord> = {}): AloRecord => ({
    id,
    kind: "task",
    body: { title: id, due, done: false },
    updatedAt: new Date(now).toISOString(),
    revision: 0,
    dirty: false,
    deleted: false,
    ...extra,
  });
  const hour = 60 * 60 * 1000;
  const rows = [
    task("soon", new Date(now + hour).toISOString()),
    task("due", new Date(now - 1).toISOString()),
    task("later", new Date(now + 25 * hour).toISOString()),
    task("invalid", "bad"),
    task("deleted", new Date(now).toISOString(), { deleted: true }),
    task("done", new Date(now).toISOString(), {
      body: { title: "done", due: new Date(now).toISOString(), done: true },
    }),
    task("not a task", new Date(now).toISOString(), { kind: "note" }),
  ];
  const before = JSON.stringify(rows);
  assert.deepEqual(selectAloTaskReminders(rows, now), [
    { id: "due", title: "due", due: now - 1, overdue: true },
    { id: "soon", title: "soon", due: now + hour, overdue: false },
  ]);
  assert.equal(JSON.stringify(rows), before);
  assert.deepEqual(selectAloTaskReminders(rows, NaN), []);
});
