import assert from "node:assert/strict";
import { test } from "node:test";
import {
  miraLocalToolExamples,
  canPrefillMiraLocalTool,
} from "../src/lib/mira-local-tool-examples";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers";

test("Mira discovery presents only harmless examples recognized by the exact installed local parser", () => {
  const examples = miraLocalToolExamples();
  assert.deepEqual(
    examples.filter(({ id }) => id !== "text").map(({ id }) => id),
    ["calculate", "conversion", "max-strength", "plates", "warmup", "recipe"],
  );
  assert.equal(new Set(examples.map(({ id }) => id)).size, examples.length);
  for (const { prompt, label, preview } of examples) {
    assert(prompt.length > 0 && prompt.length <= 2000);
    assert(label && preview);
    assert(answerMiraLocalTool(prompt));
    assert(!/https?:\/\/|(?:api[- ]?key|token|password)/i.test(prompt));
  }
  assert.equal(
    examples.some(({ id }) => id === "text"),
    Boolean(answerMiraLocalTool("Doppelte Zeilen entfernen:\nApfel\nBirne\nApfel")),
  );
});

test("draft insertion fails closed across account and epoch changes, whitespace and attachments", () => {
  const valid = {
    owner: "owner",
    ownerEpoch: 1,
    currentOwner: "owner",
    currentEpoch: 1,
    draft: "",
    attachments: 0,
    busy: false,
  };
  assert(canPrefillMiraLocalTool(valid));
  for (const change of [
    { currentOwner: "other" },
    { currentEpoch: 2 },
    { currentOwner: null },
    { owner: null },
    { draft: " " },
    { draft: "existing" },
    { attachments: 1 },
    { busy: true },
  ]) {
    assert(!canPrefillMiraLocalTool({ ...valid, ...change }));
  }
});
