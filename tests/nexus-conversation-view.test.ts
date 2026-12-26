import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  canApplyNexusConversation,
  visibleNexusConversation,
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
