import test from "node:test";
import assert from "node:assert/strict";
import { dayView, recentApps, visibleShortcuts, gameShelf } from "../src/lib/alo-day";
import { readLabels, organize, background } from "../src/lib/conversation-layout";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope";
test("day boundaries and manual modes", () => {
  assert.equal(dayView("auto", 5).greeting, "Guten Morgen");
  assert.equal(dayView("auto", 12).greeting, "Guten Tag");
  assert.equal(dayView("auto", 18).greeting, "Guten Abend");
  assert.deepEqual(dayView("off", 7), { ids: [], greeting: "" });
  assert.equal(dayView("training", 22).ids[0], "training");
});
test("history is unique, bounded and cannot introduce restricted links", () => {
  const ids = recentApps('["a",null,"admin","b","c","d","e"]', "b");
  assert.deepEqual(ids, ["b", "a", "admin", "c", "d"]);
  assert.deepEqual(visibleShortcuts([{ id: "a" }, { id: "b" }], ids), [{ id: "b" }, { id: "a" }]);
  assert.deepEqual(recentApps("{"), []);
});
test("game shelf intersects input filter, ignores future and invalid dates, retains original order", () => {
  const games = ["a", "b", "c", "d"].map((game) => ({ game }));
  const store = {
    favorites: ["c", "unknown"],
    lastPlayed: {
      a: new Date(100).toISOString(),
      b: new Date(200).toISOString(),
      c: new Date(500).toISOString(),
      d: "bad",
    },
  };
  assert.deepEqual(gameShelf(games, store, "recent", 250), [games[1], games[0]]);
  assert.deepEqual(gameShelf(games, store, "favorites"), [games[2]]);
  assert.equal(gameShelf(games, store, "all")[0].game, "c");
  assert.equal(games[0].game, "a");
});
test("pins are stable and folders cannot restore removed sessions", () => {
  const list = [{ id: "first" }, { id: "second" }, { id: "third" }];
  const labels = readLabels(
    '[{"id":"second","pinned":true,"folder":"Sport"},{"id":"gone","pinned":true,"folder":"Sport"}]',
  );
  assert.deepEqual(organize(list, labels, ""), [list[1], list[0], list[2]]);
  assert.deepEqual(organize(list, labels, "Sport"), [list[1]]);
  assert.throws(() => readLabels('[{"folder":5}]'));
});
test("account preferences isolate synthetic users and backends and reject arbitrary wallpaper CSS", () => {
  for (const key of ["alo-mira-folders", "alo-nexus-wallpaper", "alo-day", "alo-recent-apps"]) {
    assert.notEqual(scopedStorageKey(key, "a", "local"), scopedStorageKey(key, "b", "local"));
    assert.notEqual(scopedStorageKey(key, "a", "local"), scopedStorageKey(key, "a", "other"));
  }
  assert.equal(background("url(x)"), "plain");
  assert.equal(background("sea"), "sea");
});
