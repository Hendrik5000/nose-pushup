import test from "node:test";
import assert from "node:assert/strict";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store";
import {
  footballFavoritesKey,
  readAccountFootballFavorites,
  toggleAccountFootballFavorite,
} from "../src/lib/account-football-favorites";

function fixture() {
  const values = new Map([
    ["alo-favorite-teams", JSON.stringify(["Legacy Sports"])],
    ["alo-football-favorites", JSON.stringify(["Legacy Football"])],
  ]);
  let fail = false;
  return {
    values,
    fail: () => {
      fail = true;
    },
    store: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (fail) throw new Error("storage");
        values.set(key, value);
      },
    },
  };
}
test("shared favorites never adopt legacy or other account data, including A-B-A", () => {
  const f = fixture();
  setAloOwner("a");
  const a = getAloOwnerEpoch();
  assert.deepEqual(readAccountFootballFavorites("a", a, f.store), []);
  assert.deepEqual(toggleAccountFootballFavorite("a", a, "BVB", f.store), {
    ok: true,
    teams: ["BVB"],
  });
  setAloOwner("b");
  const b = getAloOwnerEpoch();
  assert.deepEqual(readAccountFootballFavorites("b", b, f.store), []);
  assert.deepEqual(toggleAccountFootballFavorite("a", a, "Old", f.store), {
    ok: false,
    reason: "account",
  });
  assert.deepEqual(toggleAccountFootballFavorite("b", b, "Bayern", f.store), {
    ok: true,
    teams: ["Bayern"],
  });
  setAloOwner("a");
  assert.deepEqual(toggleAccountFootballFavorite("a", a, "Old", f.store), {
    ok: false,
    reason: "account",
  });
  assert.deepEqual(readAccountFootballFavorites("a", getAloOwnerEpoch(), f.store), ["BVB"]);
  assert.equal(f.values.get("alo-favorite-teams"), JSON.stringify(["Legacy Sports"]));
  assert.equal(f.values.get("alo-football-favorites"), JSON.stringify(["Legacy Football"]));
  setAloOwner(null);
});
test("failed writes preserve the stored list and the cap does not evict other teams", () => {
  const f = fixture();
  setAloOwner("a");
  const a = getAloOwnerEpoch();
  const teams = Array.from({ length: 20 }, (_, i) => "Team " + i);
  f.values.set(footballFavoritesKey("a"), JSON.stringify(teams));
  assert.deepEqual(toggleAccountFootballFavorite("a", a, "New", f.store), {
    ok: false,
    reason: "limit",
  });
  assert.deepEqual(readAccountFootballFavorites("a", a, f.store), teams);
  f.fail();
  assert.deepEqual(toggleAccountFootballFavorite("a", a, "Team 1", f.store), {
    ok: false,
    reason: "storage",
  });
  assert.deepEqual(readAccountFootballFavorites("a", a, f.store), teams);
  setAloOwner(null);
});
