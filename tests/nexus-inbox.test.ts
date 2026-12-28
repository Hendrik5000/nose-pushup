import assert from "node:assert/strict";
import test from "node:test";
import {
  NEXUS_UNREAD_LIMIT,
  nexusChatKey,
  nexusUnreadLabel,
  noteNexusMessage,
  oldestNexusRead,
  readEmbeddedPreview,
  readNexusPreview,
  sortNexusDms,
  sortNexusRooms,
  type NexusPreviews,
} from "../src/lib/nexus-inbox.ts";

const message = (created_at: string, change: object = {}) => ({
  room_id: "a" as string | null,
  conversation_id: null as string | null,
  user_id: "mia",
  content: "Hallo",
  created_at,
  ...change,
});
const known: NexusPreviews = {
  "room:a": {
    latest: { content: "Alt", created_at: "2026-12-28T10:00:00Z", user_id: "mia" },
    unread: 2,
    error: false,
  },
};

test("a message belongs to exactly one chat", () => {
  assert.equal(nexusChatKey({ room_id: "a", conversation_id: null }), "room:a");
  assert.equal(nexusChatKey({ room_id: null, conversation_id: "a" }), "dm:a");
  assert.equal(nexusChatKey({ room_id: "a", conversation_id: "a" }), null);
  assert.equal(nexusChatKey({ room_id: null, conversation_id: null }), null);
});

test("only messages after the read mark count, and a missing answer is not a zero", () => {
  const row = {
    latest: [{ content: "Neu", created_at: "2026-12-28T12:00:00Z", user_id: "mia" }],
    unread: [
      { created_at: "2026-12-28T12:00:00Z" },
      { created_at: "2026-12-28T11:00:00Z" },
      { created_at: "2026-12-28T10:00:00Z" },
    ],
  };
  assert.equal(readEmbeddedPreview(row)?.unread, 3);
  assert.equal(readEmbeddedPreview(row, "2026-12-28T11:00:00Z")?.unread, 1);
  assert.equal(readEmbeddedPreview(row)?.latest?.content, "Neu");
  assert.deepEqual(readEmbeddedPreview({ latest: [], unread: [] }), {
    latest: null,
    unread: 0,
    error: false,
  });
  assert.equal(readEmbeddedPreview({}), null);
  assert.equal(readEmbeddedPreview({ latest: [] }), null);
});

test("the oldest read mark limits the request; a broken mark lifts the limit", () => {
  assert.equal(
    oldestNexusRead(["2026-12-28T11:00:00Z", "2026-12-01T00:00:00+00:00", "2026-12-28T10:00:00Z"]),
    "2026-12-01T00:00:00+00:00",
  );
  assert.equal(oldestNexusRead([]), undefined);
  assert.equal(oldestNexusRead(["2026-12-28T11:00:00Z", "kaputt"]), undefined);
});

test("an arriving message updates its row once and never counts own messages", () => {
  const next = noteNexusMessage(known, message("2026-12-28T11:00:00Z"), false, false);
  assert.equal(next["room:a"].unread, 3);
  assert.equal(next["room:a"].latest?.content, "Hallo");
  // The same event twice, or an older one arriving late.
  assert.equal(noteNexusMessage(next, message("2026-12-28T11:00:00Z"), false, false), next);
  assert.equal(noteNexusMessage(next, message("2026-12-28T09:00:00Z"), false, false), next);

  assert.equal(
    noteNexusMessage(known, message("2026-12-28T11:00:00Z"), true, false)["room:a"].unread,
    2,
  );
  assert.equal(
    noteNexusMessage(known, message("2026-12-28T11:00:00Z"), false, true)["room:a"].unread,
    0,
  );
  const unknown = { "room:a": { ...known["room:a"], unread: null } };
  assert.equal(
    noteNexusMessage(unknown, message("2026-12-28T11:00:00Z"), false, false)["room:a"].unread,
    null,
  );
  // A chat that is not in the list yet needs the whole list.
  const other = message("2026-12-28T11:00:00Z", { room_id: "b" });
  assert.equal(noteNexusMessage(known, other, false, false), known);
});

test("opening a chat clears its count but does not hide a failed preview", () => {
  assert.equal(readNexusPreview(known, "room:a")["room:a"].unread, 0);
  assert.equal(readNexusPreview(known, "room:b"), known);
  const failed = { "room:a": { latest: null, unread: null, error: true } };
  assert.equal(readNexusPreview(failed, "room:a"), failed);
});

test("counts are honest up to the limit", () => {
  assert.deepEqual(nexusUnreadLabel(1), { short: "1", long: "1 ungelesene Nachricht" });
  assert.equal(nexusUnreadLabel(NEXUS_UNREAD_LIMIT - 1).short, "99");
  assert.deepEqual(nexusUnreadLabel(NEXUS_UNREAD_LIMIT), {
    short: "99+",
    long: "Mehr als 99 ungelesene Nachrichten",
  });
});

test("favourites come first, then the latest conversation, quiet rooms by name", () => {
  const room = (id: string, name: string) => ({ id, name, description: null });
  const at: Record<string, string> = {
    old: "2026-12-01T00:00:00Z",
    new: "2026-12-28T00:00:00Z",
  };
  const rooms = [room("z", "Zebra"), room("old", "Alt"), room("o", "Öl"), room("new", "Neu")];
  assert.deepEqual(
    sortNexusRooms(rooms, ["o"], (id) => at[id]).map(({ id }) => id),
    ["o", "new", "old", "z"],
  );
  const dm = (id: string, last_message_at: string) => ({
    id,
    other_id: id,
    other_name: id,
    last_message_at,
  });
  // The last message counts, the stored time only as long as it is unknown.
  assert.deepEqual(
    sortNexusDms(
      [dm("old", "2026-12-30T00:00:00Z"), dm("x", "2026-12-02T00:00:00Z")],
      (id) => at[id],
    ).map(({ id }) => id),
    ["x", "old"],
  );
});
