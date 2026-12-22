import assert from "node:assert/strict";
import { test } from "node:test";
import { getAloOwner, getMiraGrants, saveMiraGrants, setAloOwner } from "../src/lib/alo-store";
import { readAloSecuritySummary, revokeAloMiraContext } from "../src/lib/alo-security-summary";

test("security status is account scoped and revoke is verified without changing another account", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const owner = getAloOwner(),
    values = new Map<string, string>();
  const fakeWindow = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  try {
    setAloOwner("alice");
    saveMiraGrants({ training: true, rooms: ["room1", "room1", "room2"] }, "alice");
    saveMiraGrants({ training: true, rooms: ["other"] }, "bob");
    assert.deepEqual(readAloSecuritySummary("alice"), {
      userId: "alice",
      training: true,
      nexusRoomCount: 2,
      workspaceSync: false,
    });
    const oldSetItem = fakeWindow.localStorage.setItem;
    fakeWindow.localStorage.setItem = () => {
      throw Error("quota");
    };
    assert.throws(() => revokeAloMiraContext("alice"), /quota/);
    fakeWindow.localStorage.setItem = oldSetItem;
    assert.equal(readAloSecuritySummary("alice").training, true);
    assert.deepEqual(revokeAloMiraContext("alice"), {
      userId: "alice",
      training: false,
      nexusRoomCount: 0,
      workspaceSync: false,
    });
    assert.deepEqual(getMiraGrants("bob"), { training: true, rooms: ["other"] });
    setAloOwner("bob");
    assert.throws(() => revokeAloMiraContext("alice"), /Konto geändert/);
    assert.equal(readAloSecuritySummary("bob").nexusRoomCount, 1);
  } finally {
    setAloOwner(owner);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
