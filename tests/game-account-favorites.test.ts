import test from "node:test";
import assert from "node:assert/strict";
import {
  applyGameFavoritePreference,
  readGameFavoritePreference,
  validGameFavoritePreference,
} from "../src/lib/game-account-favorites";
import { engagementKey } from "../src/lib/private-engagement";
import { validAccountPreference } from "../src/lib/account-preferences";
import { PRIVATE_GAME_IDS } from "../src/lib/private-game-policy";

function fixture() {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  };
}

test("only known game IDs, without duplicate, private metadata or usage counts enter the account preference", () => {
  for (const value of [[], [...PRIVATE_GAME_IDS], ["chess", "grid-defense"]]) {
    assert.equal(validGameFavoritePreference(value), true);
    assert.equal(validAccountPreference("game-favorites", value), true);
  }
  for (const value of [
    ["chess", "chess"],
    ["retired"],
    ["darts"],
    ["secret"],
    { favorites: ["chess"], sessionCounts: { chess: 500 } },
    ["chess", 1],
    null,
  ]) {
    assert.equal(validGameFavoritePreference(value), false);
    assert.equal(validAccountPreference("game-favorites", value), false);
  }
});

test("restoring cloud favorites preserves exact private local counts, timestamps and retired games", () => {
  const { values, storage } = fixture();
  const a = engagementKey("game-extras", "account-a");
  const b = engagementKey("game-extras", "account-b");
  const original = {
    lastPlayed: { chess: "2026-12-30T12:00:00.000Z" },
    sessionCounts: { chess: 67 },
    favorites: ["retired", "chess"],
    futureMetadata: { keep: true },
  };
  values.set(a, JSON.stringify(original));
  values.set(b, JSON.stringify({ ...original, favorites: ["kupferkern"] }));
  assert.deepEqual(readGameFavoritePreference("account-a", storage), ["chess"]);
  applyGameFavoritePreference("account-a", ["grid-defense"], storage);
  assert.deepEqual(JSON.parse(values.get(a)!), {
    ...original,
    favorites: ["retired", "grid-defense"],
  });
  assert.deepEqual(JSON.parse(values.get(b)!), { ...original, favorites: ["kupferkern"] });
  assert.equal(readGameFavoritePreference("other-account", storage), null);
  applyGameFavoritePreference("account-a", [], storage);
  assert.deepEqual(JSON.parse(values.get(a)!).favorites, ["retired"]);
  assert.deepEqual(readGameFavoritePreference("account-a", storage), []);
  // A deliberately emptied supported-only list is a real preference.
  values.set(a, JSON.stringify({ ...original, favorites: [] }));
  assert.deepEqual(readGameFavoritePreference("account-a", storage), []);
  values.set(a, JSON.stringify({ lastPlayed: {}, sessionCounts: {} }));
  assert.equal(readGameFavoritePreference("account-a", storage), null);
  values.set(a, "{damaged");
  assert.throws(() => readGameFavoritePreference("account-a", storage));
  assert.throws(() => applyGameFavoritePreference("account-a", ["chess"], storage));
  assert.equal(values.get(a), "{damaged");
});
