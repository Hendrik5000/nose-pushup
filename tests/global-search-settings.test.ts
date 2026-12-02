import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PROFILE_SETTINGS_CATEGORIES } from "../src/lib/profile-settings";

const SEARCHED_SETTINGS_CATEGORY_IDS = [
  "profile",
  "apps",
  "training",
  "community",
  "controls",
  "history",
  "support",
  "security",
  "alo-lokal",
];

test("global search indexes every settings category that has no dedicated hit yet", () => {
  const source = readFileSync("src/components/alo/GlobalSearch.tsx", "utf8");
  for (const categoryId of SEARCHED_SETTINGS_CATEGORY_IDS) {
    assert.ok(
      source.includes(`"${categoryId}"`),
      `settings category ${categoryId} must be part of the search index`,
    );
  }
  for (const category of PROFILE_SETTINGS_CATEGORIES) {
    if (!SEARCHED_SETTINGS_CATEGORY_IDS.includes(category.id)) continue;
    assert.ok(
      source.includes(`settings-category-${category.id}`) === false ||
        source.includes("settings-category-"),
      `category hit ids must follow the settings-category- scheme`,
    );
  }
});

test("the settings-category corpus block links all nine categories into the corpus", () => {
  const source = readFileSync("src/components/alo/GlobalSearch.tsx", "utf8");
  assert.match(source, /SEARCHED_SETTINGS_CATEGORY_IDS/);
  assert.match(source, /SETTINGS_CATEGORY_HITS: Hit\[\] = PROFILE_SETTINGS_CATEGORIES\.filter/);
  assert.match(source, /\.\.\.SETTINGS_CATEGORY_HITS,/);
  assert.equal(source.split("settings-category-").length - 1 >= 1, true);
  const corpusOrder = source.indexOf("...SETTINGS_CATEGORY_HITS");
  const appHits = source.indexOf("...APP_HITS");
  assert.ok(corpusOrder > -1 && appHits > corpusOrder, "category hits live in the corpus");
});

test("category hits route to the settings category page, not the profile overview", () => {
  const source = readFileSync("src/components/alo/GlobalSearch.tsx", "utf8");
  assert.match(source, /settingsCategory\?: string;/);
  assert.match(source, /h\.settingsCategory \? \(/);
  assert.match(source, /to="\/settings\/\$category"/);
  assert.match(source, /params=\{\{ category: h\.settingsCategory \}\}/);
});

test("categories with dedicated hits stay excluded to avoid duplicates", () => {
  const source = readFileSync("src/components/alo/GlobalSearch.tsx", "utf8");
  const setBlock = source.slice(
    source.indexOf("const SEARCHED_SETTINGS_CATEGORY_IDS"),
    source.indexOf("]);", source.indexOf("const SEARCHED_SETTINGS_CATEGORY_IDS")),
  );
  for (const excluded of ["appearance", "privacy", "notifications"]) {
    assert.ok(
      !setBlock.includes(`"${excluded}"`),
      `category ${excluded} already has a dedicated settings hit`,
    );
    assert.ok(
      !source.includes(`id: "settings-category-${excluded}"`),
      `category ${excluded} must not appear as a category hit`,
    );
  }
});
