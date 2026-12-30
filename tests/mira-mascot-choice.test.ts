import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_MIRA_MASCOT,
  MIRA_MASCOTS,
  miraMascotEmotion,
  miraMascotStorageKey,
  readMiraMascotChoice,
  saveMiraMascotChoice,
} from "../src/lib/mira-mascot.ts";

test("choices persist independently by account; invalid legacy value falls back", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const a = miraMascotStorageKey("account-a");
  const b = miraMascotStorageKey("account-b");
  assert.notEqual(a, b);
  assert.equal(readMiraMascotChoice(storage, a), DEFAULT_MIRA_MASCOT);
  assert.deepEqual(
    MIRA_MASCOTS.map((m) => m.id).slice(0, 3),
    ["pixel", "orbit", "nova"],
    "the pixel robots stay",
  );
  saveMiraMascotChoice(storage, a, "orbit");
  saveMiraMascotChoice(storage, b, "nova");
  assert.equal(readMiraMascotChoice(storage, a), "orbit");
  assert.equal(readMiraMascotChoice(storage, b), "nova");
  values.set(a, "invalid");
  assert.equal(readMiraMascotChoice(storage, a), DEFAULT_MIRA_MASCOT);
  assert.equal(readMiraMascotChoice(storage, b), "nova");
});

test("storage failure is not reported as a successful selection", () => {
  assert.throws(() =>
    saveMiraMascotChoice(
      {
        setItem: () => {
          throw Error("unavailable");
        },
      },
      "key",
      "pixel",
    ),
  );
  assert.throws(() =>
    readMiraMascotChoice(
      {
        getItem: () => {
          throw Error("unavailable");
        },
      },
      "key",
    ),
  );
});

test("emotion maps only to verified chat UI state, not user sentiment or inferred content", () => {
  assert.equal(miraMascotEmotion({ loading: true, error: true, replyReady: true }), "thinking");
  assert.equal(miraMascotEmotion({ loading: false, error: true, replyReady: true }), "sad");
  assert.equal(miraMascotEmotion({ loading: false, error: false, replyReady: true }), "happy");
  assert.equal(miraMascotEmotion({ loading: false, error: false, replyReady: false }), "idle");
});
