import assert from "node:assert/strict";
import test from "node:test";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
import {
  readMiraReplyPreferences,
  saveMiraReplyPreferences,
  resetMiraReplyPreference,
} from "../src/lib/mira-reply-preference-storage.ts";

test("reset changes only confirmed field and rejects stale account, snapshot or invalid field", () => {
  const values = new Map<string, string>();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    },
  });
  try {
    setAloOwner("a");
    const epoch = getAloOwnerEpoch();
    const old = { length: "short", language: "en" } as const;
    assert.equal(saveMiraReplyPreferences("a", epoch, old), true);
    assert.equal(resetMiraReplyPreference("a", epoch, "length", old), true);
    assert.deepEqual(readMiraReplyPreferences("a"), { length: "standard", language: "en" });
    assert.equal(resetMiraReplyPreference("a", epoch, "language", old), false);
    assert.equal(
      saveMiraReplyPreferences("a", epoch, { length: "short", language: "de" }, old),
      false,
    );
    const current = readMiraReplyPreferences("a");
    setAloOwner("b");
    setAloOwner("a");
    assert.equal(resetMiraReplyPreference("a", epoch, "language", current), false);
    assert.equal(
      resetMiraReplyPreference("a", getAloOwnerEpoch(), "wrong" as never, current),
      false,
    );
    assert.equal(resetMiraReplyPreference("a", getAloOwnerEpoch(), "language", current), true);
    assert.deepEqual(readMiraReplyPreferences("a"), { length: "standard", language: "de" });
  } finally {
    setAloOwner(null);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
