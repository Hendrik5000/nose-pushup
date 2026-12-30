import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  validAccountPreference,
  samePreference,
  choosePreferenceSync,
} from "../src/lib/account-preferences";

test("only fixed explicit interests and tempo are accepted", () => {
  for (const tempo of ["calm", "normal", "brisk"])
    assert.equal(validAccountPreference("mira-tempo", tempo), true);
  for (const tempo of ["voice://device", 1.15, { voice: "private identifier", tempo: "normal" }])
    assert.equal(validAccountPreference("mira-tempo", tempo), false);
  for (const interests of [[], ["games"], ["fitness", "games", "organize", "connect"]])
    assert.equal(validAccountPreference("marketplace-interests", interests), true);
  for (const interests of [["games", "games"], ["unknown"], ["games", { secret: true }], "games"])
    assert.equal(validAccountPreference("marketplace-interests", interests), false);
});
test("interests compare as a set; clearing is explicit and CAS protects stale edits", () => {
  assert.equal(samePreference(["games", "fitness"], ["fitness", "games"]), true);
  assert.equal(samePreference(["games"], []), false);
  const remote = { key: "marketplace-interests" as const, value: ["games" as const], revision: 3 };
  assert.equal(choosePreferenceSync(remote, { value: [], baseRevision: 3 }, true), "upload");
  assert.equal(choosePreferenceSync(remote, { value: [], baseRevision: 2 }, true), "conflict");
  assert.equal(choosePreferenceSync(remote, null, true), "download");
});
test("the SQL replacement retains original keys and never weakens account security", () => {
  const sql = readFileSync(
    new URL(
      "../supabase/migrations/20261230221100_account_preferences_interests_tempo.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const key of [
    "profile-look",
    "mira-model",
    "mira-gemini-mode",
    "mira-reply",
    "mira-mascot",
    "mira-tempo",
    "marketplace-interests",
  ])
    assert.ok(sql.includes("when '" + key + "'"));
  assert.match(sql, /jsonb_array_length\(value\) <= 4/);
  assert.doesNotMatch(sql, /disable row level security|drop policy|grant |create function/i);
  assert.ok(sql.indexOf("add constraint") < sql.indexOf("drop constraint"));
});
