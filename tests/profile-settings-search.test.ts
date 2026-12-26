import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterProfileSettingsGroups,
  PROFILE_SETTINGS_GROUPS,
} from "../src/lib/profile-settings.ts";

const ids = (query: string) =>
  filterProfileSettingsGroups(query).flatMap((group) => group.categories);

test("finds real control settings with independent words and synonyms", () => {
  assert.deepEqual(ids("vibration ton"), ["controls"]);
  assert.deepEqual(ids("TON   VIBRATION"), ["controls"]);
  assert.deepEqual(ids("haptik sound"), ["controls"]);
});

test("supports German accents, transliteration and English appearance keywords", () => {
  for (const query of ["Menüfarbe", "Menufarbe", "Menuefarbe", "DARK MODE", "schwarz dock"]) {
    assert.deepEqual(ids(query), ["appearance"], query);
  }
  assert.deepEqual(ids("nutzungszaehler"), ["alo-lokal"]);
  assert.deepEqual(ids("oeffentliches profil"), ["community"]);
});

test("does not combine matches across categories or invent a destination", () => {
  assert.deepEqual(ids("vibration wecker"), []);
  assert.deepEqual(ids("nicht vorhanden"), []);
  assert.deepEqual(ids("x".repeat(201)), []);
});

test("empty search preserves group and category order; filtering does not mutate", () => {
  assert.deepEqual(filterProfileSettingsGroups("  "), PROFILE_SETTINGS_GROUPS);
  assert.deepEqual(ids("alo fernbedienung"), ["notifications"]);
  assert.deepEqual(filterProfileSettingsGroups(""), PROFILE_SETTINGS_GROUPS);
});
