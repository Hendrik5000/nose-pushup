import test from "node:test";
import assert from "node:assert/strict";
import { THEMES } from "../src/lib/theme";
import { validAccountPreference } from "../src/lib/account-preferences";
import {
  LEGACY_THEME_FAVORITES_KEY,
  readLegacyThemeFavorites,
  readThemeFavoritePreference,
  themeFavoritesKey,
  validThemeFavorites,
  writeThemeFavoritePreference,
} from "../src/lib/theme-account-favorites";

test("only the fourteen known palette IDs are syncable, without duplicates or arbitrary appearance data", () => {
  for (const value of [[], THEMES.map((theme) => theme.id), ["mono", "rose"]]) {
    assert.equal(validThemeFavorites(value), true);
    assert.equal(validAccountPreference("theme-favorites", value), true);
  }
  for (const value of [
    null,
    ["mono", "mono"],
    ["unknown"],
    ["#ffffff"],
    [17],
    { favorites: ["mono"], accent: "#eeeeee" },
  ]) {
    assert.equal(validThemeFavorites(value), false);
    assert.equal(validAccountPreference("theme-favorites", value), false);
  }
});

test("old device favorites never populate a registered account without explicit adoption", () => {
  const values = new Map<string, string>([
    [LEGACY_THEME_FAVORITES_KEY, '["rose","old","rose","solar"]'],
  ]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  assert.deepEqual(readLegacyThemeFavorites(storage), ["rose", "solar"]);
  assert.equal(readThemeFavoritePreference("A", storage), null);
  assert.equal(readThemeFavoritePreference("B", storage), null);
  writeThemeFavoritePreference("A", ["mono"], storage);
  writeThemeFavoritePreference("B", [], storage);
  assert.deepEqual(readThemeFavoritePreference("A", storage), ["mono"]);
  assert.deepEqual(readThemeFavoritePreference("B", storage), []);
  assert.equal(values.get(LEGACY_THEME_FAVORITES_KEY), '["rose","old","rose","solar"]');
  values.set(themeFavoritesKey("B"), "{invalid");
  assert.throws(() => readThemeFavoritePreference("B", storage));
  assert.equal(values.get(themeFavoritesKey("B")), "{invalid");
});
