import { test } from "node:test";
import assert from "node:assert/strict";
import {
  friendGoals,
  friendGoalAccept,
  friendGoalProposal,
} from "../src/lib/nexus-friend-goals.ts";
import type { LocalMessage } from "../src/lib/local-chat.ts";
const id = "11111111-1234-1234-1234-123456789012";
const acceptId = "22222222-1234-1234-1234-123456789012";
const day = "2026-12-29";
const proposal: LocalMessage = {
  id,
  room_id: null,
  conversation_id: "dm",
  user_id: "a",
  content: friendGoalProposal(day, "Spazieren")!,
  created_at: day + "T10:00:00Z",
  edited_at: null,
  reply_to_id: null,
};
const accept: LocalMessage = {
  ...proposal,
  id: acceptId,
  user_id: "b",
  content: friendGoalAccept(id)!,
  created_at: day + "T11:00:00Z",
};
test("only other participant confirms an actual private proposal", () => {
  assert.equal(friendGoals([proposal], "dm", "a", "b", day)[0].accepted, false);
  assert.equal(friendGoals([proposal, accept], "dm", "b", "a", day)[0].accepted, true);
  for (const bad of [
    { ...accept, user_id: "a" },
    { ...accept, user_id: "c" },
    { ...accept, conversation_id: "other" },
    { ...accept, room_id: "public" },
    { ...accept, edited_at: day },
    { ...accept, created_at: day + "T09:00:00Z" },
  ]) {
    assert.equal(friendGoals([proposal, bad], "dm", "a", "b", day)[0].accepted, false);
  }
  assert.deepEqual(friendGoals([{ ...proposal, edited_at: day }, accept], "dm", "a", "b", day), []);
  assert.deepEqual(friendGoals([proposal, accept], "dm", "a", "b", "2026-12-30"), []);
});
test("rejects malformed or oversized goals and invalid IDs", () => {
  assert.equal(friendGoalProposal("2026-02-31", "Walk"), null);
  assert.equal(friendGoalProposal(day, "bad\nline"), null);
  assert.equal(friendGoalProposal(day, "x".repeat(121)), null);
  assert.equal(friendGoalAccept("bad"), null);
});
