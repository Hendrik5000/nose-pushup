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
    getSession: async () => {
      checks++;
      if (onCheck) onCheck();
      return { data: { session: { user: { id: owner, is_anonymous: guest } } } };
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
