import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PROFILE_SETTINGS_CATEGORIES } from "../src/lib/profile-settings.ts";
import { APP_SETTINGS_ENTRIES } from "../src/lib/app-settings.ts";

const source = readFileSync("src/components/alo/GlobalSearch.tsx", "utf8");

test("global search indexes every actual settings category without separate duplicate placeholders", () => {
  assert.equal(PROFILE_SETTINGS_CATEGORIES.length, 12);
  assert.equal(new Set(PROFILE_SETTINGS_CATEGORIES.map((c) => c.id)).size, 12);
  assert.match(source, /SETTINGS_CATEGORY_HITS: Hit\[\] = PROFILE_SETTINGS_CATEGORIES\.map/);
  assert.doesNotMatch(source, /SEARCHED_SETTINGS_CATEGORY_IDS|const SETTINGS: Hit/);
  assert.match(source, /id: `settings-category-\$\{category.id\}`/);
  assert.match(source, /category.subtitle/);
  assert.match(source, /\.\.\.SETTINGS_CATEGORY_HITS,/);
});

test("category hits route to the actual settings category page, not the profile overview", () => {
  assert.match(source, /settingsCategory\?: string;/);
  assert.match(source, /h\.settingsCategory \? \(/);
  assert.match(source, /to="\/settings\/\$category"/);
  assert.match(source, /params=\{\{ category: h\.settingsCategory \}\}/);
});

test("Mira and Health settings use typed app-setting links; alarm uses its real view", () => {
  assert.deepEqual(
    APP_SETTINGS_ENTRIES.map((a) => a.id),
    ["mira", "health", "alarm"],
  );
  assert.match(source, /APP_SETTINGS_ENTRIES\.map/);
  assert.match(source, /to="\/settings\/apps\/\$appId"/);
  assert.match(source, /params=\{\{ appId: h\.appSettingsId \}\}/);
  assert.match(source, /search=\{\{ from: "" \}\}/);
  assert.match(source, /entry.id === "alarm" \? \{\} : \{ appSettingsId: entry.id \}/);
});
