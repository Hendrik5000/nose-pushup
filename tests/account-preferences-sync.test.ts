import assert from "node:assert/strict";
import test from "node:test";
import {
  choosePreferenceSync,
  normalizeMiraModel,
  normalizeProfileLook,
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
