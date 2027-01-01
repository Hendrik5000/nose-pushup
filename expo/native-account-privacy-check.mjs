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
