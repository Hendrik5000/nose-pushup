import assert from "node:assert/strict";
import test from "node:test";
import { selectMiraWorkChoice } from "../src/lib/mira-work-selection.ts";

const shared = { id: "shared", model: "openrouter/free", provider: { id: "openrouter" } };
const ownFree = { id: "openrouter/free", model: "openrouter/free", provider: { id: "openrouter" } };
const hydrogen = {
  id: "gemini-4-hydrogen",
  model: "gemini-4-hydrogen",
  provider: { id: "google" },
};
const flash = {
  id: "gemini-3.1-flash-lite",
  model: "gemini-3.1-flash-lite",
  provider: { id: "google" },
};

test("Agent and Code prefer Google's enabled model even alongside shared OpenRouter Free", () => {
  assert.equal(selectMiraWorkChoice([shared, flash, hydrogen], "", "auto"), flash);
  assert.equal(selectMiraWorkChoice([shared, hydrogen, flash], "", "gemini-3.1-flash-lite"), flash);
  assert.equal(selectMiraWorkChoice([shared], "", "auto"), shared);
  assert.equal(selectMiraWorkChoice([hydrogen, ownFree], "", "openrouter/free"), ownFree);
});

test("a deliberately selected provider never silently falls back after access is lost", () => {
  assert.equal(selectMiraWorkChoice([shared], "", "gemini-4-hydrogen"), undefined);
  assert.equal(selectMiraWorkChoice([shared], "gemini-3.1-flash-lite", "auto"), undefined);
  assert.equal(selectMiraWorkChoice([hydrogen], "", "openrouter/free"), undefined);
  assert.equal(selectMiraWorkChoice([hydrogen], "shared", "auto"), undefined);
  assert.equal(selectMiraWorkChoice([shared, hydrogen], "shared", "gemini-4-hydrogen"), shared);
});
