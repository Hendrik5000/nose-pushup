import assert from "node:assert/strict";
import { createNativeMiraActivityStore } from "./native-mira-activity.js";
let date = 1800000000000;
const data = new Map();
let readbackFailure = false;
const storage = {
  async getItemAsync(key) {
    return data.get(key) ?? null;
  },
  async setItemAsync(key, value) {
    data.set(key, readbackFailure ? "[]" : value);
  },
};
const store = createNativeMiraActivityStore(storage, () => date);
const ok = () => true;
await Promise.all([
  store.append("user-a", ok, "shopping-add", 2),
  store.append("user-a", ok, "cards-add", 3),
]);
assert.deepEqual(await store.read("user-a", ok), [
  ["cards-add", date, 3],
  ["shopping-add", date, 2],
]);
assert.deepEqual(await store.read("user-b", ok), []);
await assert.rejects(() => store.append("user-a", ok, "secret text", 1));
await assert.rejects(() => store.append("user-a", ok, "grade-add", 0));
await assert.rejects(() => store.read("user-a", () => false));
assert.throws(() => store.read("temp", ok));
assert.equal(data.size, 1);
date += 7 * 24 * 60 * 60 * 1000;
assert.deepEqual(await store.read("user-a", ok), []);
assert.equal(data.get("mira.activity.v1.user-a"), "[]");
for (let i = 0; i < 30; i++) await store.append("user-a", ok, "grade-add", 1);
assert.equal((await store.read("user-a", ok)).length, 25);
await store.clear("user-a", ok);
assert.deepEqual(await store.read("user-a", ok), []);
readbackFailure = true;
await assert.rejects(() => store.append("user-a", ok, "countdown-add", 1));
console.log(
  "Mira activity: account isolation, serialization, limits, retention, clear and readback passed",
);
