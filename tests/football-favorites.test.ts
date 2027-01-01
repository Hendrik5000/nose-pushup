import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FOOTBALL_FAVORITES_LIMIT,
  FOOTBALL_FAVORITES_STORAGE_KEY,
  isFavoriteTeam,
  parseFootballFavorites,
  readFootballFavorites,
  toggleFootballFavorite,
  writeFootballFavorites,
} from "../src/lib/football-favorites";

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => (values.has(key) ? values.get(key)! : null),
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

test("parseFootballFavorites validates, trims, dedupes and caps honestly", () => {
  assert.deepEqual(parseFootballFavorites(null), []);
  assert.deepEqual(parseFootballFavorites("Bayern"), []);
  assert.deepEqual(parseFootballFavorites([42]), []);
  assert.deepEqual(parseFootballFavorites(["  Bayern München ", "Dortmund", "Bayern München"]), [
    "Bayern München",
    "Dortmund",
  ]);
  const tooMany = Array.from({ length: 30 }, (_, index) => `Team ${index + 1}`);
  const capped = parseFootballFavorites(tooMany);
  assert.equal(capped.length, FOOTBALL_FAVORITES_LIMIT);
  assert.equal(capped[0], "Team 1");
});

test("favorites round-trip through storage and survive broken JSON", () => {
  const storage = fakeStorage();
  assert.deepEqual(readFootballFavorites(storage), []);
  writeFootballFavorites(storage, ["Bayern München", "Bayer 04 Leverkusen"]);
  assert.deepEqual(readFootballFavorites(storage), ["Bayern München", "Bayer 04 Leverkusen"]);
  const broken = fakeStorage({ [FOOTBALL_FAVORITES_STORAGE_KEY]: "{not json" });
  assert.deepEqual(readFootballFavorites(broken), []);
  assert.deepEqual(readFootballFavorites(null), []);
});

test("toggleFootballFavorite adds and removes without duplicates", () => {
  assert.deepEqual(toggleFootballFavorite([], "Bayern München"), ["Bayern München"]);
  assert.deepEqual(toggleFootballFavorite(["Bayern München"], "BVB"), ["BVB", "Bayern München"]);
  assert.deepEqual(toggleFootballFavorite(["BVB", "Bayern München"], "BVB"), ["Bayern München"]);
  assert.deepEqual(toggleFootballFavorite(["BVB"], "   "), ["BVB"]);
  assert.equal(isFavoriteTeam(["BVB", "FC Bayern"], "FC Bayern"), true);
  assert.equal(isFavoriteTeam(["BVB", "FC Bayern"], "Schalke"), false);
});

test("the sports pages wire favorites to the account with honest labels and storage", () => {
  const root = process.cwd();
  const read = (file: string) => readFileSync(resolve(root, "src/" + file), "utf8");
  for (const file of ["routes/sports.tsx", "routes/football.tsx", "routes/match.$matchId.tsx"]) {
    const route = read(file);
    assert.match(route, /useAccountFootballFavorites\(\)/);
    assert.match(route, /favoriteMessage && \(\s*<p role="status"/);
    assert.doesNotMatch(
      route,
      /readFootballFavorites\(window\.localStorage\)|writeFootballFavorites\(/,
    );
  }
  assert.match(read("routes/sports.tsx"), /title="Lieblingsteams"/);
  const hook = read("hooks/useAccountFootballFavorites.ts");
  assert.match(hook, /toggleAccountFootballFavorite\(current.owner, epoch, team, storage\(\)\)/);
  const parts = read("components/sports/SportsParts.tsx");
  assert.match(parts, /aus Lieblingsteams entfernen/);
  assert.match(parts, /als Lieblingsteam merken/);
  assert.match(parts, /deinem Konto\s+auf diesem Ger/);
  assert.match(parts, /gespeichert, ohne\s+Cloud-Synchronisierung/);
  assert.match(parts, /aria-pressed=\{active\}/);
  const lib = read("lib/football-favorites.ts");
  assert.match(lib, /REIN LOKAL/);
  assert.match(lib, /Kein Cloud-Sync/);
});
