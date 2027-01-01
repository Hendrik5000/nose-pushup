import assert from "node:assert/strict";
import {
  createFriendsClient,
  createPostfachClient,
  parsePostfachItems,
  searchPostfachItems,
  filterAloNotifications,
  isActionable,
  isUnread,
  groupPostfachByDate,
  formatFriendCodeInput,
} from "./inbox-data.ts";
const id = "8d052068-4412-4c59-a10b-6dca5acba412";
const fake = {
  id,
  kind: "friend_request",
  ref_id: id,
  payload: { from_name: "Müller" },
  created_at: "2026-03-04T10:00:00Z",
};
const rows = parsePostfachItems([
  fake,
  { ...fake, kind: "unknown" },
  { ...fake, id: "invalid" },
  { ...fake, kind: "feature_release", payload: { title: "Hi", body: "https://example.com" } },
]);
assert.equal(rows.length, 1);
assert(isActionable(rows[0]));
assert(isUnread(rows[0]));
assert.equal(searchPostfachItems(rows, "muller").length, 1);
assert.equal(searchPostfachItems(rows, id).length, 0);
assert.equal(filterAloNotifications(rows, "calls").length, 0);
assert.equal(filterAloNotifications(rows, "invites").length, 1);
assert.equal(groupPostfachByDate(rows, new Date(fake.created_at))[0].key, "today");
assert.equal(
  isActionable(
    { ...rows[0], kind: "battle_invitation", expiresAt: fake.created_at },
    Date.parse(fake.created_at),
  ),
  false,
);
assert.equal(formatFriendCodeInput("abcd 2345"), "ABCD-2345");
const calls = [];
const f = createFriendsClient({
  rpc: async (...a) => {
    calls.push(a);
    return { data: "accepted", error: null };
  },
});
await assert.rejects(f.respond("invalid", true));
assert.equal((await f.sendRequestByCode("bad")).ok, false);
assert.equal(calls.length, 0);
assert.equal(await f.respond(id, true), "accepted");
assert.deepEqual(calls, [["respond_to_friend_request", { p_friendship_id: id, p_accept: true }]]);
const m = createPostfachClient({
  list: async () => ({ data: [fake] }),
  markRead: async (ids) => {
    assert.deepEqual(ids, [id]);
    return { error: null };
  },
  remove: async () => ({ error: { code: "42501" } }),
});
assert.deepEqual(await m.list(), rows);
await m.markRead([id, "invalid"]);
await assert.rejects(m.remove([id]));
console.log("Inbox tests passed");
