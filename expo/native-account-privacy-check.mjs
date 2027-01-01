import assert from "node:assert/strict";
import { createActivityPrivacyConfirmation } from "./native-account-privacy.js";

const uid = "a",
  other = "b";
let epoch = 0,
  owner = uid,
  writes = 0,
  checks = 0,
  onCheck = null,
  onWrite = null,
  guest = false;
const lease = () => {
  const captured = epoch;
  return { owner, current: () => epoch === captured };
};
const db = {
  auth: {
    getUser: async () => {
      checks++;
      if (onCheck) onCheck();
      return { data: { user: { id: owner, is_anonymous: guest } } };
    },
  },
  from(table) {
    assert.equal(table, "profiles");
    const calls = [];
    return {
      update(value) {
        calls.push(["update", value]);
        return this;
      },
      eq(column, value) {
        calls.push([column, value]);
        return this;
      },
      select(value) {
        assert.equal(value, "id");
        return this;
      },
      async single() {
        assert.deepEqual(calls, [
          ["update", { share_activity: true }],
          ["id", uid],
          ["share_activity", false],
        ]);
        writes++;
        if (onWrite) onWrite();
        return { data: { id: uid } };
      },
    };
  },
};
function switchTo(next) {
  owner = next;
  epoch++;
}
let confirm = createActivityPrivacyConfirmation(db, lease(), uid, true);
assert.equal(await confirm(), "saved");
assert.equal(await confirm(), "stale");
assert.equal(writes, 1);
confirm = createActivityPrivacyConfirmation(db, lease(), uid, true);
switchTo(other);
switchTo(uid);
assert.equal(await confirm(), "stale");
assert.equal(writes, 1);
confirm = createActivityPrivacyConfirmation(db, lease(), uid, true);
onCheck = () => {
  switchTo(other);
  switchTo(uid);
};
assert.equal(await confirm(), "stale");
assert.equal(writes, 1);
onCheck = null;
confirm = createActivityPrivacyConfirmation(db, lease(), uid, true);
onWrite = () => {
  switchTo(other);
  switchTo(uid);
};
assert.equal(await confirm(), "stale");
assert.equal(writes, 2);
onWrite = null;
assert.equal(
  await createActivityPrivacyConfirmation(db, { owner: other, current: () => true }, uid, true)(),
  "stale",
);
assert.equal(await createActivityPrivacyConfirmation(db, undefined, uid, true)(), "stale");
assert.equal(writes, 2);
guest = true;
assert.equal(await createActivityPrivacyConfirmation(db, lease(), uid, true)(), "stale");
assert.equal(writes, 2);
console.log(
  "Native account privacy: owner, epoch, stale dialog, session race, receipt race, guest refusal and one-shot confirmation passed",
);

const { saveDisplayName } = await import("./native-account-privacy.js");
guest = false;
let stored = null,
  nameWrites = 0,
  afterWrite;
const names = {
  auth: db.auth,
  from(table) {
    assert.equal(table, "profiles");
    return {
      update(patch) {
        assert.deepEqual(Object.keys(patch), ["display_name"]);
        const constraints = [];
        return {
          eq(key, v) {
            constraints.push([key, v]);
            return this;
          },
          is(key, v) {
            assert.equal(v, null);
            return this.eq(key, v);
          },
          select(fields) {
            assert.equal(fields, "id,display_name");
            return this;
          },
          async maybeSingle() {
            assert.deepEqual(constraints[0], ["id", uid]);
            assert.equal(constraints[1][0], "display_name");
            if (owner !== uid || guest !== false || constraints[1][1] !== stored)
              return { data: null };
            nameWrites++;
            stored = patch.display_name;
            afterWrite?.();
            return { data: { id: uid, display_name: stored } };
          },
        };
      },
    };
  },
};
owner = uid;
onCheck = null;
const rename = (prior, value, account = lease()) =>
  saveDisplayName(names, account, uid, prior, value);
assert.equal(await rename(null, "  Alo  "), "saved");
assert.equal(stored, "Alo");
assert.equal(await rename("Alo", " Alo "), "unchanged");
assert.equal(await rename("Alo", "x".repeat(61)), "invalid");
assert.equal(await rename(null, "Stale"), "conflict");
const expired = lease();
epoch++;
assert.equal(await rename("Alo", "Test", expired), "stale");
guest = true;
assert.equal(await rename("Alo", "Guest"), "stale");
guest = false;
owner = other;
assert.equal(await rename("Alo", "Other", { owner: uid, current: () => true }), "stale");
owner = uid;
assert.equal(nameWrites, 1);
guest = undefined;
assert.equal(await rename("Alo", "Unknown guest"), "stale");
guest = false;
onCheck = () => {
  switchTo(other);
  switchTo(uid);
};
assert.equal(await rename("Alo", "Race"), "stale");
onCheck = null;
assert.equal(nameWrites, 1);
afterWrite = () => {
  switchTo(other);
  switchTo(uid);
};
assert.equal(await rename("Alo", "  "), "stale");
assert.equal(stored, null);
assert.equal(nameWrites, 2);
console.log(
  "Native display name: scoped writes, nulls, conflict, length, owner and receipt guards passed",
);

// Profile quick actions are real owner-guarded read-only previews.
const { readNativeProfileSocial } = await import("./native-profile-social.js");
const member = "11111111-1111-4111-8111-111111111111",
  friend = "22222222-2222-4222-8222-222222222222",
  stranger = "33333333-3333-4333-8333-333333333333";
let memberEpoch = 0,
  memberId = member,
  isGuest = false,
  changeAfter = null;
const scope = () => {
  const e = memberEpoch,
    id = memberId;
  return { owner: id, current: () => e === memberEpoch && id === memberId };
};
const publicRows = [
  { id: "earned", title: "Sicherer Test-Erfolg", category: "reps", icon: "🏅", hidden: true },
  { id: "secret", title: "Nicht anzeigen", category: "battle", icon: "⚔", hidden: true },
  { id: "open", title: "Offener Test", category: "level", icon: "⭐", hidden: false },
];
let tables = {
  user_achievements: [{ user_id: member, achievement_id: "earned" }],
  achievements: publicRows,
  friendships: [{ requester_id: member, addressee_id: friend, status: "accepted" }],
  public_profiles: [{ id: friend, display_name: "Testfreund" }],
};
let queried = [];
const readDb = {
  auth: { getUser: async () => ({ data: { user: { id: memberId, is_anonymous: isGuest } } }) },
  from(table) {
    const calls = [];
    const chain = {
      select(columns) {
        calls.push(["select", columns]);
        return chain;
      },
      eq(column, value) {
        calls.push(["eq", column, value]);
        return chain;
      },
      or(value) {
        calls.push(["or", value]);
        return chain;
      },
      in(column, values) {
        calls.push(["in", column, values]);
        return chain;
      },
      order(column, options) {
        calls.push(["order", column, options]);
        return chain;
      },
      limit(count) {
        calls.push(["limit", count]);
        return chain;
      },
      then(resolve) {
        queried.push({ table, calls });
        if (table === changeAfter) {
          memberId = stranger;
          memberEpoch++;
          memberId = member;
          memberEpoch++;
        }
        resolve({ data: tables[table] });
      },
    };
    return chain;
  },
};
let social = await readNativeProfileSocial(readDb, scope(), member, "trophies");
assert.equal(social.status, "ready");
assert.deepEqual(social.rows, [
  { id: "earned", title: "Sicherer Test-Erfolg", category: "reps", icon: "🏅", unlocked: true },
  { id: "secret", title: "Verborgener Erfolg", category: null, icon: null, unlocked: false },
  { id: "open", title: "Offener Test", category: "level", icon: "⭐", unlocked: false },
]);
assert.deepEqual(
  queried.map((x) => x.table),
  ["user_achievements", "achievements"],
);
assert(queried[0].calls.some((x) => x[0] === "eq" && x[1] === "user_id" && x[2] === member));
queried = [];
social = await readNativeProfileSocial(readDb, scope(), member, "friends");
assert.deepEqual(social, { status: "ready", rows: [{ id: friend, name: "Testfreund" }] });
assert.deepEqual(
  queried.map((x) => x.table),
  ["friendships", "public_profiles"],
);
assert(
  queried[1].calls.some(
    (x) => x[0] === "in" && x[1] === "id" && x[2].length === 1 && x[2][0] === friend,
  ),
);
queried = [];
isGuest = true;
assert.equal((await readNativeProfileSocial(readDb, scope(), member, "friends")).status, "guest");
assert.equal(queried.length, 0);
isGuest = false;
tables.friendships = [{ requester_id: stranger, addressee_id: friend, status: "accepted" }];
assert.equal(
  (await readNativeProfileSocial(readDb, scope(), member, "friends")).status,
  "unavailable",
);
assert.equal(queried.length, 1);
tables.friendships = [{ requester_id: member, addressee_id: friend, status: "accepted" }];
queried = [];
tables.user_achievements = [{ user_id: stranger, achievement_id: "secret" }];
assert.equal(
  (await readNativeProfileSocial(readDb, scope(), member, "trophies")).status,
  "unavailable",
);
assert.equal(queried.length, 1);
tables.user_achievements = [{ user_id: member, achievement_id: "earned" }];
queried = [];
changeAfter = "friendships";
assert.equal((await readNativeProfileSocial(readDb, scope(), member, "friends")).status, "stale");
assert.equal(queried.length, 1);
changeAfter = "achievements";
assert.equal((await readNativeProfileSocial(readDb, scope(), member, "trophies")).status, "stale");
changeAfter = null;
const mismatched = { owner: member, current: () => true };
memberId = stranger;
queried = [];
assert.equal(
  (await readNativeProfileSocial(readDb, mismatched, member, "friends")).status,
  "stale",
);
assert.equal(queried.length, 0);
memberId = member;
tables.user_achievements = null;
assert.equal(
  (await readNativeProfileSocial(readDb, scope(), member, "trophies")).status,
  "unavailable",
);
assert.equal(queried.length, 1);
console.log(
  "Native profile trophy/friend read-only owner, hidden title, guest and A-B-A tests passed",
);
