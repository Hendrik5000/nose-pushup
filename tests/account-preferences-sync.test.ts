import assert from "node:assert/strict";
import test from "node:test";
import {
  choosePreferenceSync,
  normalizeLifeLook,
  normalizeMiraModel,
  normalizeProfileLook,
  parseCloudPreferenceRows,
  samePreference,
  validAccountPreference,
} from "../src/lib/account-preferences";

test("only explicit non-secret preference shapes can be synchronized", () => {
  assert.equal(validAccountPreference("mira-model", "openrouter/free"), true);
  assert.equal(validAccountPreference("mira-model", "paid/model"), false);
  assert.equal(validAccountPreference("mira-gemini-mode", "openrouter/free"), false);
  assert.equal(validAccountPreference("mira-mascot", "mochi"), true);
  assert.equal(
    validAccountPreference("mira-reply", { length: "short", language: "de", apiKey: "test" }),
    false,
  );
  assert.equal(
    validAccountPreference("profile-look", { ...normalizeProfileLook(null), secret: "test" }),
    false,
  );
  assert.equal(
    validAccountPreference("profile-look", {
      banner: "own",
      frame: true,
      place: 50,
      picture: "javascript:alert(1)",
    }),
    false,
  );
  assert.equal(
    validAccountPreference("profile-look", {
      banner: "own",
      frame: true,
      place: 50,
      picture: "data:image/jpeg;base64,AAAA",
    }),
    true,
  );
  assert.equal(normalizeMiraModel("invalid"), "auto");
});

test("a new device restores cloud preferences, but never silently overwrites them", () => {
  const remote = { key: "mira-model" as const, value: "openrouter/free", revision: 3 };
  assert.equal(choosePreferenceSync(remote, null, true), "download");
  assert.equal(
    choosePreferenceSync(remote, { value: "auto", baseRevision: null }, true),
    "conflict",
  );
  assert.equal(choosePreferenceSync(remote, { value: "auto", baseRevision: 2 }, true), "conflict");
  assert.equal(choosePreferenceSync(remote, { value: "auto", baseRevision: 3 }, true), "upload");
  assert.equal(
    choosePreferenceSync(remote, { value: "openrouter/free", baseRevision: 2 }, true),
    "download",
  );
  assert.equal(choosePreferenceSync(null, null, false), "unchanged");
  assert.equal(choosePreferenceSync(null, null, true), "bootstrap");
  assert.equal(choosePreferenceSync(null, { value: "auto", baseRevision: 0 }, true), "upload");
  assert.equal(choosePreferenceSync(null, { value: "auto", baseRevision: 1 }, true), "conflict");
});
test("JSONB key ordering is irrelevant when matching synced preferences", () => {
  assert.equal(
    samePreference({ length: "short", language: "de" }, { language: "de", length: "short" }),
    true,
  );
  assert.equal(
    samePreference({ length: "short", language: "de" }, { language: "en", length: "short" }),
    false,
  );
});

test("Life RPG sync only accepts known private equipped IDs, never ability facts", () => {
  assert.equal(
    validAccountPreference("life-look", { frame: "frame-all", badge: "badge-mind-2" }),
    true,
  );
  assert.equal(validAccountPreference("life-look", { frame: "", badge: "" }), true);
  for (const bad of [
    { frame: "frame-cheat", badge: "" },
    { frame: "badge-strength-1", badge: "" },
    { frame: "frame-strength", badge: "badge-strength-5" },
    { frame: "frame-strength", badge: "badge-all-1" },
    { frame: "", badge: "", xp: 100 },
    { frame: "", badge: "", apiKey: "test" },
    { frame: "" },
  ])
    assert.equal(validAccountPreference("life-look", bad), false);
  assert.deepEqual(normalizeLifeLook({ frame: "frame-mind", badge: "badge-unknown-1" }), {
    frame: "frame-mind",
    badge: "",
  });
  const selected = { frame: "frame-mind", badge: "badge-mind-2" };
  const remote = { key: "life-look" as const, value: selected, revision: 3 };
  assert.equal(choosePreferenceSync(remote, null, true), "download");
  assert.equal(
    choosePreferenceSync(remote, { value: { frame: "", badge: "" }, baseRevision: 2 }, true),
    "conflict",
  );
  assert.equal(
    choosePreferenceSync(remote, { value: { frame: "", badge: "" }, baseRevision: 3 }, true),
    "upload",
  );
});

test("future cloud keys do not block existing preferences, but malformed known rows do", () => {
  const known = { key: "mira-model", value: "auto", revision: 2 };
  assert.deepEqual(
    parseCloudPreferenceRows([
      { key: "future-preserved-choice", value: { v: 42 }, revision: 1 },
      known,
    ]),
    [known],
  );
  assert.equal(parseCloudPreferenceRows([known, known]), null);
  assert.equal(parseCloudPreferenceRows([{ ...known, value: "paid/model" }]), null);
  assert.equal(parseCloudPreferenceRows([{ ...known, revision: 0 }]), null);
  assert.equal(parseCloudPreferenceRows([{ ...known, key: null }]), null);
});

test("equipped Life RPG look is owner-scoped even while the cloud is unavailable", async () => {
  const { getAloOwnerEpoch, setAloOwner } = await import("../src/lib/alo-store");
  const { readAccountPreference, saveAccountPreference } =
    await import("../src/lib/account-preferences-sync");
  const data = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      dispatchEvent: () => true,
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
      },
    },
  });
  try {
    setAloOwner("member-a");
    const epoch = getAloOwnerEpoch();
    const look = { frame: "frame-strength", badge: "badge-mind-1" };
    assert.equal(saveAccountPreference("member-a", "life-look", look), true);
    assert.deepEqual(readAccountPreference("member-a", "life-look"), look);
    setAloOwner("member-b");
    assert.notEqual(getAloOwnerEpoch(), epoch);
    assert.equal(readAccountPreference("member-a", "life-look"), null);
    assert.equal(saveAccountPreference("member-a", "life-look", { frame: "", badge: "" }), false);
    assert.equal(readAccountPreference("member-b", "life-look"), null);
    assert.equal(saveAccountPreference("member-b", "life-look", { frame: "", badge: "" }), true);
    setAloOwner("member-a");
    assert.deepEqual(readAccountPreference("member-a", "life-look"), look);
  } finally {
    setAloOwner(null);
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
