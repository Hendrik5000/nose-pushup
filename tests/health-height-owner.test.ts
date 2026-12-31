import assert from "node:assert/strict";
import { test } from "node:test";
import { getStoredHeightCm, setStoredHeightCm } from "../src/lib/body-metrics";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope";

test("local height is isolated by account and never reads or removes unowned legacy data", () => {
  const values = new Map<string, string>([["alo-health-height-cm", "180"]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  assert.equal(getStoredHeightCm("a", storage), null);
  assert.equal(getStoredHeightCm(null, storage), null);
  assert.equal(setStoredHeightCm(null, 185, storage), false);
  assert.equal(setStoredHeightCm("a", 165, storage), true);
  assert.equal(getStoredHeightCm("b", storage), null);
  assert.equal(setStoredHeightCm("b", 195, storage), true);
  assert.equal(getStoredHeightCm("a", storage), 165);
  assert.equal(getStoredHeightCm("b", storage), 195);
  assert.equal(setStoredHeightCm("a", 900, storage), false);
  assert.equal(getStoredHeightCm("a", storage), 165);
  assert.equal(setStoredHeightCm("a", null, storage), true);
  assert.equal(getStoredHeightCm("a", storage), null);
  assert.equal(values.get(scopedStorageKey("alo-health-height-cm", "b")), "195");
  assert.equal(values.get("alo-health-height-cm"), "180");
});
