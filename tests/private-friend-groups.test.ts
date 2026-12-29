import test from "node:test";
import assert from "node:assert/strict";
import { setAloOwner, getAloOwnerEpoch } from "../src/lib/alo-store.ts";
import {
  saveFriendGroup,
  readFriendGroups,
  removeFriendGroup,
  filterConfirmedFriends,
} from "../src/lib/private-friend-groups.ts";
test("local private friend groups persist only IDs, resolve only current friends and reject stale edits/accounts", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => data.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const [group] = saveFriendGroup("one", epoch, "Gaming", ["a", "b", "a"], ["a", "b", "c"]);
    assert.deepEqual(group.friendIds, ["a", "b"]);
    assert.throws(() => saveFriendGroup("one", epoch, "gaming", ["a"], ["a"]));
    assert.throws(() => saveFriendGroup("one", epoch, "Unknown", ["secret"], ["a"]));
    const filter = { owner: "one", epoch, ids: group.friendIds };
    assert.deepEqual(filterConfirmedFriends([{ id: "a" }, { id: "c" }], "one", filter), [
      { id: "a" },
    ]);
    const [updated] = saveFriendGroup("one", epoch, "Gaming", ["c"], ["a", "b", "c"], group);
    assert.deepEqual(updated.friendIds, ["c"]);
    assert.throws(() => removeFriendGroup("one", epoch, group));
    setAloOwner("two");
    assert.deepEqual(readFriendGroups("two", getAloOwnerEpoch()), []);
    assert.deepEqual(filterConfirmedFriends([{ id: "b" }], "two", filter), [{ id: "b" }]);
    assert.throws(() => saveFriendGroup("one", epoch, "Stale", [], []));
    setAloOwner("one");
    assert.throws(() => removeFriendGroup("one", epoch, updated));
    assert.equal(removeFriendGroup("one", getAloOwnerEpoch(), updated).length, 0);
    assert.ok([...data.values()].every((value) => !value.includes("displayName")));
  } finally {
    setAloOwner(null);
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
