import assert from "node:assert/strict";
import test from "node:test";
import { setAloOwner } from "../src/lib/alo-store.ts";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope.ts";
import {
  addWaterMl,
  clearMood,
  getMood,
  getWaterMl,
  hasLegacyHealthLog,
  setMood,
  setWaterMl,
  undoWaterMl,
} from "../src/lib/extra-features.ts";

test("water and mood logs are isolated and unowned historical entries are preserved", () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "window");
  const day = "2026-12-23";
  const legacyWater = JSON.stringify({ [day]: 900 });
  const legacyMood = JSON.stringify({ [day]: 2 });
  const values = new Map([
    ["np-water", legacyWater],
    ["np-mood", legacyMood],
  ]);
  let fail = false;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (fail) throw new Error("quota");
          values.set(key, value);
        },
      },
    },
  });
  try {
    setAloOwner("a");
    assert.equal(getWaterMl(day), 0);
    assert.equal(getMood(day), null);
    assert.equal(hasLegacyHealthLog("water"), true);
    assert.equal(hasLegacyHealthLog("mood"), true);
    assert.equal(addWaterMl(350, day), 350);
    assert.equal(setMood(4, day), true);

    setAloOwner("b");
    assert.equal(getWaterMl(day), 0);
    assert.equal(getMood(day), null);
    assert.equal(addWaterMl(500, day), 500);
    assert.equal(setMood(1, day), true);
    fail = true;
    assert.equal(addWaterMl(500, day), 500);
    assert.equal(undoWaterMl(250, day), 500);
    assert.equal(setWaterMl(0, day), 500);
    assert.equal(setMood(5, day), false);
    assert.equal(clearMood(day), false);
    assert.equal(getMood(day), 1);
    fail = false;
    assert.equal(clearMood(day), true);
    assert.equal(undoWaterMl(250, day), 250);

    setAloOwner("a");
    assert.equal(getWaterMl(day), 350);
    assert.equal(getMood(day), 4);
    assert.equal(values.get("np-water"), legacyWater);
    assert.equal(values.get("np-mood"), legacyMood);
    assert.notEqual(scopedStorageKey("np-water", "a"), scopedStorageKey("np-water", "b"));

    values.set(scopedStorageKey("np-water", "a"), "null");
    values.set(scopedStorageKey("np-mood", "a"), JSON.stringify({ [day]: 3.5 }));
    assert.equal(getWaterMl(day), 0);
    assert.equal(getMood(day), null);
  } finally {
    setAloOwner(null);
    if (prior) Object.defineProperty(globalThis, "window", prior);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
