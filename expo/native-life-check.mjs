import assert from "node:assert/strict";
import { readNativeLifeFacts } from "./native-life.js";
import { lifeSkills, lifeLevel } from "./life-rpg.ts";

const uid = "00000000-0000-4000-8000-000000000001";
const friend = "00000000-0000-4000-8000-000000000002";
const other = "00000000-0000-4000-8000-000000000003";
let current = true,
  identity = uid,
  guest = false,
  calls = [],
  workouts = 5,
  rows = [
    { requester_id: uid, addressee_id: friend, status: "accepted" },
    { requester_id: friend, addressee_id: uid, status: "accepted" },
  ],
  profile = { id: uid, battle_wins: 2, battle_losses: 1, longest_streak: 7 };
let deferred = null;
const db = {
  auth: { getUser: async () => ({ data: { user: { id: identity, is_anonymous: guest } } }) },
  from(table) {
    calls.push(table);
    const query = {
      select(columns, opts) {
        if (table === "workouts")
          assert.deepEqual([columns, opts], ["id", { count: "exact", head: true }]);
        return this;
      },
      eq(key, value) {
        if (table === "workouts") {
          assert.deepEqual([key, value], ["user_id", uid]);
          return deferred ?? Promise.resolve({ count: workouts });
        }
        if (table === "profiles") assert.deepEqual([key, value], ["id", uid]);
        if (table === "friendships") assert.deepEqual([key, value], ["status", "accepted"]);
        return this;
      },
      maybeSingle: async () => ({ data: profile }),
      or(value) {
        assert.equal(value, "requester_id.eq." + uid + ",addressee_id.eq." + uid);
        return this;
      },
      limit(count) {
        assert.equal(count, 301);
        return Promise.resolve({ data: rows });
      },
    };
    return query;
  },
};
const run = () => readNativeLifeFacts(db, uid, () => current);
const valid = await run();
assert.equal(valid.status, "ready");
assert.deepEqual(
  [valid.facts.workouts, valid.facts.battles, valid.facts.friends, valid.facts.longestStreak],
  [5, 3, 1, 7],
);
assert.equal(valid.facts.bosses, null);
assert.equal(lifeSkills(valid.facts).find((s) => s.id === "strength").points, 50);
assert.equal(lifeLevel(lifeSkills(valid.facts)).level, 4);
assert.deepEqual(calls, ["workouts", "profiles", "friendships"]);
calls = [];
identity = other;
assert.equal((await run()).status, "stale");
assert.deepEqual(calls, []);
identity = uid;
guest = true;
assert.equal((await run()).status, "guest");
assert.deepEqual(calls, []);
guest = false;
workouts = 0;
profile = { id: other, battle_wins: 20, battle_losses: 10, longest_streak: 99 };
rows = [{ requester_id: other, addressee_id: friend, status: "accepted" }];
const partial = await run();
assert.deepEqual(
  [
    partial.facts.workouts,
    partial.facts.battles,
    partial.facts.longestStreak,
    partial.facts.friends,
  ],
  [0, null, null, null],
);
rows = Array.from({ length: 301 }, () => ({
  requester_id: uid,
  addressee_id: friend,
  status: "accepted",
}));
assert.equal((await run()).facts.friends, null);
let resolveRead;
deferred = new Promise((resolve) => {
  resolveRead = resolve;
});
const pending = run();
await new Promise((resolve) => setImmediate(resolve));
current = false;
resolveRead({ count: 123 });
assert.deepEqual(await pending, { status: "stale", facts: null });
console.log(
  "Life sources: owner/guest, exact counts, deduplication, malformed data, zero, and stale request checks passed",
);
