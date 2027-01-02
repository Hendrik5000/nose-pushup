import assert from "node:assert/strict";
import {
  DEFAULT_NATIVE_MIRA_VOICE,
  nativeMiraVoiceCatalog,
  nativeMiraSpeechOptions,
  createNativeMiraVoiceStorage,
} from "./native-mira-voice-choice.js";

const actual = [
  { identifier: "de-local-1", name: "Deutsch", language: "de_DE", quality: "Enhanced" },
  { identifier: "en-local-1", name: "English", language: "en-US", quality: "Default" },
  { identifier: "unknown", name: "duplicate", language: "de-DE" },
  { identifier: "unknown", name: "duplicate2", language: "de-DE" },
  { identifier: "control\0", name: "bad", language: "en-US" },
];
const catalog = nativeMiraVoiceCatalog(actual);
assert.equal(catalog.length, 2);
assert.deepEqual(nativeMiraVoiceCatalog(null), []);
assert.deepEqual(nativeMiraSpeechOptions({ voice: "de-local-1", tempo: "calm" }, catalog), {
  voice: "de-local-1",
  rate: 0.85,
  language: "de-DE",
});
assert.deepEqual(
  nativeMiraSpeechOptions({ voice: "de-local-1", tempo: "brisk" }, catalog, "en-US"),
  { rate: 1.15, language: "en-US" },
);
assert.deepEqual(nativeMiraSpeechOptions({ voice: "invented", tempo: "normal" }, catalog), {
  rate: 0.96,
  language: "de-DE",
});
assert.deepEqual(nativeMiraSpeechOptions({ voice: "x", tempo: "bad" }, catalog), {
  rate: 0.96,
  language: "de-DE",
});
const owner = "11111111-2222-4333-8444-555555555555";
const account = { owner, epoch: 1, current: () => true };
const store = new Map();
let writes = 0;
const vault = {
  getItemAsync: async (key) => store.get(key) ?? null,
  setItemAsync: async (key, value) => {
    writes++;
    store.set(key, value);
  },
};
const storage = createNativeMiraVoiceStorage(vault, account);
assert.deepEqual(await storage.read(), { status: "ready", value: DEFAULT_NATIVE_MIRA_VOICE });
assert.equal(
  (await storage.save({ voice: "invented", tempo: "normal" }, catalog)).status,
  "invalid",
);
assert.equal(writes, 0);
assert.equal((await storage.save({ voice: "de-local-1", tempo: "calm" }, catalog)).status, "saved");
assert.equal(writes, 1);
assert.deepEqual(await storage.read(), {
  status: "ready",
  value: { voice: "de-local-1", tempo: "calm" },
});
assert.deepEqual(await storage.applyTempo("brisk"), {
  status: "saved",
  value: { voice: "de-local-1", tempo: "brisk" },
});
assert.equal((await storage.applyTempo("invalid")).status, "invalid");
assert.equal((await storage.applyTempo("calm", () => false)).status, "stale");
assert.deepEqual(await storage.read(), {
  status: "ready",
  value: { voice: "de-local-1", tempo: "brisk" },
});
const previous = storage.save({ voice: "en-local-1", tempo: "brisk" }, catalog);
assert.equal((await storage.save({ voice: "", tempo: "brisk" }, catalog)).status, "busy");
await previous;
const key = "alo.mira.voice." + owner;
store.set(key, "bad-json");
assert.equal((await storage.read()).status, "unavailable");
assert.equal((await storage.applyTempo("calm")).status, "unavailable");
assert.equal((await storage.save(DEFAULT_NATIVE_MIRA_VOICE, catalog)).status, "unavailable");
assert.equal(store.get(key), "bad-json");
account.epoch++;
assert.equal((await storage.save(DEFAULT_NATIVE_MIRA_VOICE, catalog)).status, "stale");
assert.equal((await storage.read()).status, "stale");
console.log(
  "Native voice choices: actual IDs, language fallback, tempo, account-scoped storage, stale and damaged record protection passed",
);
