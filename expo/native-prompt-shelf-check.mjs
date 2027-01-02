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

const travel = createPromptShelf(
  {
    getItemAsync: async (k) => map.get(k) ?? null,
    setItemAsync: async (k, v) => {
      map.set(k, v);
    },
  },
  "travel",
);
const trip = { ...row, title: "Berlin", text: "Zug 8:14\n[ ] Ticket\n[X] Tasche" };
const [saved] = await travel.change("a", ok, trip, id(10));
assert.deepEqual(await shelf.read("a", ok), []);
assert.deepEqual(await travel.read("a", ok), [saved]);
assert.deepEqual(await travel.read("b", ok), []);
assert.throws(() => createPromptShelf({}, "__proto__"), /Unbekannt/);
const { travelChecklist, toggleTravelLine } = await import("./native-travel-checklist.js");
assert.deepEqual(travelChecklist(trip.text), {
  lines: [
    { check: false, done: false, label: "Zug 8:14" },
    { check: true, done: false, label: "Ticket" },
    { check: true, done: true, label: "Tasche" },
  ],
  total: 2,
  completed: 1,
});
assert.equal(toggleTravelLine(trip.text, 1), "Zug 8:14\n[x] Ticket\n[X] Tasche");
assert.equal(toggleTravelLine(trip.text, 2), "Zug 8:14\n[ ] Ticket\n[ ] Tasche");
assert.equal(toggleTravelLine(trip.text, 0), null);
assert.equal(toggleTravelLine(trip.text, -1), null);
assert.equal(toggleTravelLine(trip.text, 1.5), null);
assert.equal(toggleTravelLine(trip.text, 99), null);
assert.equal(toggleTravelLine("[x]  unverändert\n", 0), "[ ]  unverändert\n");
console.log(
  "Travel checklist: exact Web syntax, separate scope and unknown storage kinds rejected",
);

const inbox = createPromptShelf(
  {
    getItemAsync: async (k) => map.get(k) ?? null,
    setItemAsync: async (k, v) => {
      map.set(k, v);
    },
  },
  "inbox",
);
const note = { ...row, title: "Notiz", text: "https://example.invalid/link", tag: "Schule" };
const [source] = await inbox.change("a", ok, note, id(20));
assert.deepEqual(await inbox.read("b", ok), []);
assert.deepEqual(await shelf.read("a", ok), []);
assert.equal((await travel.read("a", ok)).length, 1);
assert(!validPrompts([source]));
assert(validPrompts([source], "inbox"));
assert(!validPrompts([{ ...source, tag: "a".repeat(61) }], "inbox"));
const { copyInboxTravel } = await import("./native-prompt-shelf.js");
await copyInboxTravel(inbox, travel, "a", ok, source, id(21), id(22));
const copied = (await travel.read("a", ok)).find((x) => x.id === id(21));
assert.deepEqual(copied, { id: id(21), version: id(22), title: source.title, text: source.text });
assert.deepEqual(await inbox.read("a", ok), [source]);
assert.deepEqual(await travel.read("b", ok), []);
assert.throws(() => copyInboxTravel(inbox, shelf, "a", ok, source, id(23), id(24)), /Falsches/);
assert.throws(() => copyInboxTravel(inbox, inbox, "a", ok, source, id(23), id(24)), /Falsches/);
await assert.rejects(
  copyInboxTravel(inbox, travel, "a", () => false, source, id(23), id(24)),
  /gewechselt/,
);
await inbox.change("a", ok, { ...source, title: "Neu" }, id(25));
await assert.rejects(copyInboxTravel(inbox, travel, "a", ok, source, id(23), id(24)), /inzwischen/);
assert.equal((await travel.read("a", ok)).length, 2);
assert.equal((await inbox.read("a", ok))[0].title, "Neu");
console.log(
  "Sharebox: precise revision, separate folder, same-owner travel copy and rejected stale/foreign destination",
);
let releaseTarget, targetStarted;
const targetPending = new Promise((resolve) => {
  releaseTarget = resolve;
});
const targetReading = new Promise((resolve) => {
  targetStarted = resolve;
});
let wroteTarget = false;
const slowTravel = createPromptShelf(
  {
    getItemAsync: async () => {
      targetStarted();
      return targetPending;
    },
    setItemAsync: async () => {
      wroteTarget = true;
    },
  },
  "travel",
);
const latest = (await inbox.read("a", ok))[0];
let copyCurrent = true;
const pendingCopy = copyInboxTravel(
  inbox,
  slowTravel,
  "a",
  () => copyCurrent,
  latest,
  id(26),
  id(27),
);
await targetReading;
let sourceChanged = false;
const queuedChange = inbox.change("a", ok, { ...latest, title: "Später" }, id(28)).then(() => {
  sourceChanged = true;
});
await new Promise((resolve) => setImmediate(resolve));
assert.equal(sourceChanged, false);
copyCurrent = false;
releaseTarget(null);
await assert.rejects(pendingCopy, /gewechselt/);
await queuedChange;
assert.equal(wroteTarget, false);
assert.equal((await inbox.read("a", ok))[0].title, "Später");
