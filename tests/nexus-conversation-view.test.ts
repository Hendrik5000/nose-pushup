import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  addMissedNexusMessages,
  canApplyNexusConversation,
  createNexusLoadJournal,
  dropNexusMessage,
  firstUnreadNexusMessage,
  mergeNexusHistory,
  prependNexusHistory,
  putNexusMessage,
  visibleNexusConversation,
  type NexusConversationBatch,
} from "../src/lib/nexus-conversation-view.ts";
import { searchNexusMessages } from "../src/lib/nexus-message-search.ts";
import type { LocalMessage } from "../src/lib/local-chat";
const room = { kind: "room", id: "r1" } as const;
const other = { kind: "room", id: "r2" } as const;
const dm = { kind: "dm", id: "r1" } as const;
function message(id: string, room_id: string | null, conversation_id: string | null): LocalMessage {
  return {
    id,
    room_id,
    conversation_id,
    user_id: "a",
    content: id,
    created_at: "2026-12-23T12:00:00Z",
    edited_at: null,
    reply_to_id: null,
  };
}
test("a snapshot is visible only to the same owner and exact room or DM", () => {
  const batch = {
    owner: "a",
    target: room,
    messages: [
      message("mine", "r1", null),
      message("wrong", "r2", null),
      message("dm", null, "r1"),
      message("mixed", "r1", "r1"),
    ],
    reactions: [
      { id: "first", message_id: "mine", user_id: "b", emoji: "👍" },
      { id: "foreign", message_id: "wrong", user_id: "b", emoji: "❤️" },
    ],
  };
  const own = visibleNexusConversation(batch, "a", room);
  assert.equal(searchNexusMessages(own.messages, "wrong").total, 0);
  assert.equal(searchNexusMessages(own.messages, "mine").total, 1);
  assert.equal(
    searchNexusMessages(visibleNexusConversation(batch, "b", room).messages, "mine").total,
    0,
  );
  assert.deepEqual(
    own.messages.map((m) => m.id),
    ["mine"],
  );
  assert.deepEqual(
    own.reactions.map((r) => r.id),
    ["first"],
  );
  for (const [owner, target] of [
    ["a", other],
    ["b", room],
    ["a", dm],
    [null, room],
    ["a", null],
  ] as const) {
    assert.deepEqual(visibleNexusConversation(batch, owner, target), {
      messages: [],
      reactions: [],
    });
  }
});
test("late refresh cannot replace a newer room or owner snapshot", () => {
  assert.equal(canApplyNexusConversation(2, 2, "a", "a", room, room), true);
  assert.equal(canApplyNexusConversation(1, 2, "a", "a", room, room), false);
  assert.equal(canApplyNexusConversation(2, 2, "a", "a", room, other), false);
  assert.equal(canApplyNexusConversation(2, 2, "a", "b", room, room), false);
  assert.equal(canApplyNexusConversation(2, 2, "a", "a", room, dm), false);
});
test("Nexus scopes messages before rendering, searching, reactions and resolving attachment URLs", () => {
  const shell = readFileSync("src/components/chat/LocalChatShell.tsx", "utf8");
  assert.match(shell, /visibleNexusConversation\(conversationBatch, userId, active\)/);
  assert.match(shell, /if \(\s*!canApplyNexusConversation\(/);
  assert.match(shell, /resolveCloudExtras\(uid, current.messages\)/);
  assert.match(shell, /searchNexusMessages\(messages, search\)/);
  assert.match(shell, /const replyTo = messages.find/);
  assert.match(shell, /Suche in den geladenen Nachrichten dieses Gesprächs/);
  assert.doesNotMatch(shell, /setMessages\(msgs\)/);
});

const page = (from: number, to: number, change: Partial<NexusConversationBatch> = {}) => ({
  owner: "a",
  target: room,
  complete: false,
  messages: Array.from({ length: to - from + 1 }, (_, index) => ({
    ...message(`m${from + index}`, "r1", null),
    created_at: new Date(Date.UTC(2026, 11, 23, 12, from + index)).toISOString(),
  })),
  reactions: [{ id: `r${from}`, message_id: `m${from}`, user_id: "b", emoji: "👍" }],
  ...change,
});
const ids = (batch: NexusConversationBatch) => batch.messages.map(({ id }) => id).join(" ");

test("a reload keeps older pages, but never hides a gap", () => {
  const read = page(1, 6, { complete: true });
  const merged = mergeNexusHistory(read, page(5, 8));
  assert.equal(ids(merged), "m1 m2 m3 m4 m5 m6 m7 m8");
  assert.equal(merged.complete, true);
  assert.deepEqual(
    merged.reactions.map(({ id }) => id),
    ["r1", "r5"],
  );
  // Deleted in the meantime: the new page decides about its own range.
  const without = page(5, 8);
  without.messages.splice(1, 1);
  assert.equal(ids(mergeNexusHistory(read, without)), "m1 m2 m3 m4 m5 m7 m8");
  // Messages between both pages are unknown, so reading starts again from the new one.
  assert.equal(ids(mergeNexusHistory(read, page(8, 9))), "m8 m9");
  assert.equal(ids(mergeNexusHistory(read, page(5, 8, { owner: "b" }))), "m5 m6 m7 m8");
  assert.equal(ids(mergeNexusHistory(read, page(5, 8, { target: other }))), "m5 m6 m7 m8");
  assert.equal(ids(mergeNexusHistory(read, page(5, 8, { complete: true }))), "m5 m6 m7 m8");
  assert.equal(ids(mergeNexusHistory(null, page(5, 8))), "m5 m6 m7 m8");
});

test("an older page is added in front without doubling the shared messages", () => {
  const both = prependNexusHistory(page(4, 6), page(1, 4, { complete: true }));
  assert.equal(ids(both), "m1 m2 m3 m4 m5 m6");
  assert.equal(both.complete, true);
  assert.deepEqual(
    both.reactions.map(({ id }) => id),
    ["r1", "r4"],
  );
});

test("single messages are added in order, replaced and removed with their reactions", () => {
  const batch = page(1, 3);
  const edited = { ...batch.messages[1], content: "neu" };
  assert.equal(putNexusMessage(batch, edited).messages[1].content, "neu");
  assert.equal(ids(putNexusMessage(batch, edited)), "m1 m2 m3");
  const late = { ...page(2, 2).messages[0], id: "late" };
  assert.equal(ids(putNexusMessage(batch, late)), "m1 m2 late m3");
  const rest = dropNexusMessage(batch, "m1");
  assert.equal(ids(rest), "m2 m3");
  assert.deepEqual(rest.reactions, []);
});

test("the unread mark starts at the first message of somebody else after the read mark", () => {
  const { messages } = page(1, 5);
  messages.forEach((entry, index) => {
    entry.user_id = index === 2 ? "a" : "b";
  });
  const since = messages[1].created_at;
  assert.deepEqual(firstUnreadNexusMessage(messages, since, "a"), { id: "m4", count: 2 });
  assert.equal(firstUnreadNexusMessage(messages, messages[4].created_at, "a"), null);
  // Without a mark nobody knows what is new.
  assert.equal(firstUnreadNexusMessage(messages, undefined, "a"), null);
});

test("what arrives while a conversation is loading is not lost with the older answer", () => {
  const { messages } = page(1, 3);
  const [late] = page(5, 5).messages;
  const names = (list: LocalMessage[]) => list.map(({ id }) => id).join(" ");
  assert.equal(names(addMissedNexusMessages(messages, [late], room)), "m1 m2 m3 m5");
  assert.equal(names(addMissedNexusMessages([], [late], room)), "m5");
  // Already part of the answer, or said somewhere else.
  assert.equal(addMissedNexusMessages(messages, [messages[1]], room), messages);
  assert.equal(addMissedNexusMessages(messages, [late], other), messages);
  assert.equal(addMissedNexusMessages(messages, [late], dm), messages);
});

test("the acknowledgement and realtime insert cannot duplicate one message during a read", () => {
  const { messages } = page(1, 3);
  const [late] = page(5, 5).messages;
  const mixed = { ...late, id: "mixed", conversation_id: room.id };
  assert.deepEqual(
    addMissedNexusMessages(messages, [late, late, mixed], room).map(({ id }) => id),
    ["m1", "m2", "m3", "m5"],
  );
});

test("a read journal only accepts its account generation and target and respects deletes", () => {
  const { messages } = page(1, 3);
  const [late] = page(5, 5).messages;
  const journal = createNexusLoadJournal("a", room, 1);
  journal.record("b", room, 1, { ...late, id: "foreign" });
  journal.record("a", room, 2, { ...late, id: "new-generation" });
  journal.record("a", dm, 1, { ...late, id: "other-mode" });
  journal.record("a", room, 1, late);
  journal.record("a", room, 1, late);
  journal.remove("b", room, 1, "m1");
  journal.remove("a", room, 1, "m2");
  assert.deepEqual(
    journal.apply(messages).map(({ id }) => id),
    ["m1", "m3", "m5"],
  );
  journal.remove("a", room, 1, late.id);
  // A stale acknowledgement and an older page cannot resurrect the deleted message.
  journal.record("a", room, 1, late);
  assert.deepEqual(
    journal.apply([...messages, late]).map(({ id }) => id),
    ["m1", "m3"],
  );
});
