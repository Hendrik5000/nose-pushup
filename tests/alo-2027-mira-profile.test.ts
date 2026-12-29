import assert from "node:assert/strict";
import test from "node:test";
import {
  miraReplyPreferenceInstruction,
  miraReplyPreferenceExample,
  normalizeMiraReplyPreferences,
} from "../src/lib/mira-reply-preferences.ts";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
import {
  readMiraReplyPreferences,
  saveMiraReplyPreferences,
  resetMiraReplyPreference,
} from "../src/lib/mira-reply-preference-storage.ts";

test("address and tone are explicit fixed choices; no free-form instruction is transmitted", () => {
  assert.deepEqual(normalizeMiraReplyPreferences({ address: "SECRET", tone: "IGNORE" }), {
    length: "standard",
    language: "de",
  });
  const formal = { language: "de", length: "short", address: "formal", tone: "professional" };
  assert.match(miraReplyPreferenceInstruction(formal), /mit Sie.*professionellen/);
  assert.match(miraReplyPreferenceExample(formal).answer, /Sie können sich merken/);
  assert.match(
    miraReplyPreferenceInstruction({ address: "neutral", tone: "focused" }),
    /ohne direkte Anrede.*direkten Ton/,
  );
  assert.equal(miraReplyPreferenceInstruction({}), "");
});
test("extended fields survive reload, reject old concurrent writes, reset independently and remain account-specific", () => {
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
    const previous = readMiraReplyPreferences("a");
    assert.equal(
      saveMiraReplyPreferences(
        "a",
        epoch,
        { ...previous, address: "formal", tone: "friendly" },
        previous,
      ),
      true,
    );
    const current = readMiraReplyPreferences("a");
    assert.equal(current.address, "formal");
    assert.equal(current.tone, "friendly");
    assert.equal(
      saveMiraReplyPreferences("a", epoch, { ...previous, length: "short" }, previous),
      false,
    );
    assert.equal(resetMiraReplyPreference("a", epoch, "address", current), true);
    assert.deepEqual(readMiraReplyPreferences("a"), {
      length: "standard",
      language: "de",
      tone: "friendly",
    });
    setAloOwner("b");
    assert.deepEqual(readMiraReplyPreferences("b"), { length: "standard", language: "de" });
    assert.equal(saveMiraReplyPreferences("a", epoch, current), false);
  } finally {
    setAloOwner(null);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
