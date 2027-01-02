import assert from "node:assert/strict";
import {
  changePrompt,
  createPromptShelf,
  preparePromptMiraDraft,
  validPrompts,
} from "./native-prompt-shelf.js";
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const row = { id: id(1), version: "", title: "Lernen", text: "Zeile 1\nZeile 2" };
const ok = () => true;
const map = new Map();
const shelf = createPromptShelf({
  getItemAsync: async (k) => map.get(k) ?? null,
  setItemAsync: async (k, v) => {
    map.set(k, v);
  },
});
assert(validPrompts([]));
const [first] = await shelf.change("a", ok, row, id(2));
assert.deepEqual(first, { ...row, version: id(2) });
assert.deepEqual(await shelf.read("b", ok), []);
const [second] = await shelf.change("a", ok, { ...first, title: "Geändert" }, id(3));
await assert.rejects(shelf.change("a", ok, first, id(4)), /inzwischen/);
assert.deepEqual(await shelf.read("a", ok), [second]);
await assert.rejects(shelf.change("a", ok, { ...second, text: "\u0000" }, id(4)), /prüfen/);
await assert.rejects(
  shelf.change("a", () => false, second, id(4), true),
  /gewechselt/,
);
assert.deepEqual(await shelf.change("a", ok, second, id(4), true), []);
await assert.rejects(shelf.change("a", ok, second, id(5)), /inzwischen/);
assert.throws(() => changePrompt([], { ...row, text: "a".repeat(2001) }, id(2)), /prüfen/);
map.set("tools.prompts.bad", '{"invalid":1}');
await assert.rejects(shelf.change("bad", ok, row, id(2)), /nicht lesbar/);
assert.equal(map.get("tools.prompts.bad"), '{"invalid":1}');
let readRelease, readStarted;
const pending = new Promise((resolve) => {
  readRelease = resolve;
});
const started = new Promise((resolve) => {
  readStarted = resolve;
});
let wrote = false,
  current = true;
const deferred = createPromptShelf({
  getItemAsync: async () => {
    readStarted();
    return pending;
  },
  setItemAsync: async () => {
    wrote = true;
  },
});
const editing = deferred.change("a", () => current, row, id(2));
await started;
current = false;
readRelease(null);
await assert.rejects(editing, /gewechselt/);
assert.equal(wrote, false);
const lease = { owner: "a", epoch: 1, current: ok };
assert.deepEqual(preparePromptMiraDraft(lease, lease, row.text, "Vorhanden", false), {
  status: "ready",
  draft: "Vorhanden\n" + row.text,
});
assert.equal(
  preparePromptMiraDraft(lease, { ...lease, epoch: 2 }, row.text, "", false).status,
  "stale",
);
assert.equal(
  preparePromptMiraDraft(lease, lease, row.text, "a".repeat(6000), false).status,
  "too-long",
);
assert.equal(preparePromptMiraDraft(lease, lease, row.text, "", true).status, "busy");
assert.equal(preparePromptMiraDraft(lease, lease, " ", "", false).status, "invalid");
console.log(
  "Prompt shelf: account isolation, stale revisions, corrupt storage, bounds and draft-only handoff passed",
);
