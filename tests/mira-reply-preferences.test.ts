import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  normalizeMiraReplyPreferences,
  miraReplyPreferenceInstruction,
} from "../src/lib/mira-reply-preferences.ts";
import {
  readMiraReplyPreferences,
  saveMiraReplyPreferences,
} from "../src/lib/mira-reply-preference-storage.ts";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";

test("reply preferences accept only fixed choices, default does not change the prompt", () => {
  assert.equal(miraReplyPreferenceInstruction(null), "");
  assert.deepEqual(
    normalizeMiraReplyPreferences({
      language: "private system instruction",
      length: "unsafe",
      other: "SECRET",
    }),
    { language: "de", length: "standard" },
  );
  assert.match(
    miraReplyPreferenceInstruction({ language: "en", length: "short" }),
    /Englisch.*kurze Antwort/,
  );
  assert.match(
    miraReplyPreferenceInstruction({ language: "de", length: "detailed" }),
    /ausführliche/,
  );
  assert.doesNotMatch(miraReplyPreferenceInstruction({ length: "SECRET" }), /SECRET/);
});

test("saved reply preferences remain local and track account epoch, including A-B-A", () => {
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
    const old = getAloOwnerEpoch();
    assert.equal(
      saveMiraReplyPreferences("a", old, { language: "en", length: "short", extra: "SECRET" }),
      true,
    );
    assert.deepEqual(readMiraReplyPreferences("a"), { language: "en", length: "short" });
    setAloOwner("b");
    assert.deepEqual(readMiraReplyPreferences("a"), { language: "de", length: "standard" });
    assert.equal(saveMiraReplyPreferences("a", old, { language: "de" }), false);
    assert.deepEqual(readMiraReplyPreferences("b"), { language: "de", length: "standard" });
    assert.equal(saveMiraReplyPreferences("b", getAloOwnerEpoch(), { length: "detailed" }), true);
    setAloOwner("a");
    assert.equal(saveMiraReplyPreferences("a", old, { length: "standard" }), false);
    assert.deepEqual(readMiraReplyPreferences("a"), { language: "en", length: "short" });
    assert.ok([...values.values()].every((value) => !value.includes("SECRET")));
  } finally {
    setAloOwner(null);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("normal chat sends fixed preference, marketplace prompts exclude it", () => {
  const page = readFileSync(
    new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
    "utf8",
  );
  const server = readFileSync(new URL("../src/lib/super-ai.functions.ts", import.meta.url), "utf8");
  assert.equal(
    (page.match(/replyPreferences: readMiraReplyPreferences\(userId\)/g) ?? []).length,
    1,
  );
  assert.match(server, /replyPreferences: normalizeMiraReplyPreferences\(raw.replyPreferences\)/);
  assert.match(
    server,
    /const preference = marketplaceAuthoring\s*\? ""\s*: miraReplyPreferenceInstruction\(data.replyPreferences\)/,
  );
});
