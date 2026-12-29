import assert from "node:assert/strict";
import test from "node:test";
import {
  localConversationOverview,
  findLatestMiraComparison,
  miraReviewKind,
  MIRA_REVIEW_PROMPTS,
} from "../src/lib/mira-conversation-review.ts";
import { memoryConsentCandidate, saveConsentedMemory } from "../src/lib/mira-memory-consent.ts";
import { setMiraMemoryEnabled, loadMiraMemoryNotes } from "../src/lib/mira-memory.ts";
import { getAloOwner, setAloOwner, getAloOwnerEpoch } from "../src/lib/alo-store.ts";
test("local overview preserves real counts, indicates omitted earlier messages and bounds excerpts", () => {
  const messages = Array.from({ length: 15 }, (_, i) => ({
    role: i % 2 ? ("assistant" as const) : ("user" as const),
    content: "x".repeat(300),
  }));
  const result = localConversationOverview(messages);
  assert.equal(result.messageCount, 15);
  assert.equal(result.omitted, 3);
  assert.equal(result.recent.length, 12);
  assert.equal(result.recent[0].excerpt.length, 180);
});
test("comparison only pairs explicitly requested variant with adjacent original and answer", () => {
  const original = { role: "assistant" as const, content: "Original" };
  const variant = { role: "assistant" as const, content: "Variante" };
  const messages = [
    original,
    { role: "user" as const, content: MIRA_REVIEW_PROMPTS.short },
    variant,
  ];
  assert.deepEqual(findLatestMiraComparison(messages), {
    original: "Original",
    variant: "Variante",
    kind: "short",
  });
  assert.equal(
    findLatestMiraComparison([
      original,
      { role: "user", content: MIRA_REVIEW_PROMPTS.summary },
      variant,
    ]),
    null,
  );
  assert.equal(miraReviewKind("Zusammenfassen?"), null);
});
test("memory candidates are explicit or narrow preferences, no secrets, opt-in and account epoch", () => {
  assert.equal(
    memoryConsentCandidate("Ich bevorzuge kurze Antworten"),
    "Ich bevorzuge kurze Antworten",
  );
  assert.equal(memoryConsentCandidate("Ich wohne in einer Stadt"), null);
  assert.equal(memoryConsentCandidate("Merke dir: Meine API-Key ist geheim"), null);
  assert.equal(memoryConsentCandidate("Merke dir: Ich lerne gern Schach"), "Ich lerne gern Schach");
  const owner = getAloOwner(),
    original = globalThis.window,
    storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
      },
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    assert.throws(() => saveConsentedMemory("one", epoch, "Ich lerne gern Schach"));
    setMiraMemoryEnabled(true, "one");
    assert.equal(loadMiraMemoryNotes("one").length, 0);
    assert.equal(saveConsentedMemory("one", epoch, "Ich lerne gern Schach"), "saved");
    assert.equal(saveConsentedMemory("one", epoch, "Ich lerne gern Schach"), "exists");
    setAloOwner("two");
    setAloOwner("one");
    assert.throws(() => saveConsentedMemory("one", epoch, "Andere Notiz"));
    assert.equal(loadMiraMemoryNotes("two").length, 0);
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", {
      value: original,
      configurable: true,
      writable: true,
    });
  }
});
