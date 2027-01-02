import assert from "node:assert/strict";
import { gameOptionsStore, defaultOptions } from "./game-options.js";
import { games } from "./games.js";
const data = new Map();
let block;
const gate = new Promise((resolve) => {
  block = resolve;
});
const store = gameOptionsStore({
  getItemAsync: (key) => data.get(key),
  setItemAsync: async (key, value) => {
    await gate;
    data.set(key, value);
  },
});
assert.deepEqual(defaultOptions, { showHints: true, reduceMenuMotion: false });
for (const { game } of games) assert.deepEqual(await store.read("a", game), defaultOptions);
const one = store.write("a", "chess", { showHints: false, reduceMenuMotion: false });
const final = { showHints: false, reduceMenuMotion: true };
const two = store.write("a", "chess", final);
const reopened = store.read("a", "chess");
assert.deepEqual(await store.read("b", "chess"), defaultOptions);
assert.deepEqual(await store.read("a", "grid-defense"), defaultOptions);
block();
await Promise.all([one, two]);
assert.deepEqual(await reopened, final);
await assert.rejects(store.write("a", "chess", { showHints: true }));
await assert.rejects(store.read("", "chess"));
await assert.rejects(store.read("a", "invalid"));
assert.deepEqual(await store.read("a", "chess"), final);
data.set("games.options.a.chess", "broken");
await assert.rejects(store.read("a", "chess"));
assert.equal(data.get("games.options.a.chess"), "broken");
console.log(
  "Game settings: owner and game separation, fast reopen, invalid input and damaged data passed",
);
