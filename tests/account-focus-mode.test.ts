import assert from "node:assert/strict";
import test from "node:test";
import { setAloOwner } from "../src/lib/alo-store.ts";
import {
  exportLocalData,
  hasLegacyFocus,
  importLocalData,
  readLocal,
  writeLocal,
  type StorageLike,
} from "../src/lib/local-store.ts";
import {
  focusExpired,
  focusRemainingMs,
  isValidFocusState,
  normalizeFocusState,
  startFocus,
  stopFocus,
} from "../src/lib/focus-mode.ts";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope.ts";

function memory(): StorageLike {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (i) => [...values.keys()][i] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

test("focus is private per account and backend; an old shared timer is never adopted", () => {
  const storage = memory();
  const old = JSON.stringify(startFocus());
  storage.setItem("alo-local:focus", old);
  try {
    setAloOwner("a");
    assert.ok(hasLegacyFocus(storage));
    assert.deepEqual(readLocal("focus", stopFocus(), storage), stopFocus());
    const state = startFocus();
    assert.equal(writeLocal("focus", state, storage), true);
    const backup = exportLocalData(storage);
    setAloOwner("b");
    assert.deepEqual(readLocal("focus", stopFocus(), storage), stopFocus());
    assert.equal(importLocalData(backup, storage).skipped, 1);
    assert.equal(importLocalData({ entries: { "alo-local:focus": state } }, storage).skipped, 1);
    const foreign = scopedStorageKey("alo-local:private-focus", "b", "other-backend");
    assert.equal(importLocalData({ entries: { [foreign]: state } }, storage).skipped, 1);
    setAloOwner("a");
    assert.deepEqual(readLocal("focus", stopFocus(), storage), state);
    setAloOwner(null);
    assert.deepEqual(readLocal("focus", stopFocus(), storage), stopFocus());
    assert.equal(writeLocal("focus", state, storage), false);
    assert.deepEqual(exportLocalData(storage).entries, {});
    assert.equal(storage.getItem("alo-local:focus"), old);
  } finally {
    setAloOwner(null);
  }
});

test("focus timer restores a real deadline and rejects malformed or far-future inputs", () => {
  const storage = memory();
  try {
    setAloOwner("a");
    const now = Date.now();
    const state = startFocus(now);
    assert.equal(focusRemainingMs(state, now + 30_000), 24.5 * 60_000);
    assert.equal(focusExpired(state, state.endsAt!), true);
    assert.equal(focusRemainingMs(state, now - 60_000), 25 * 60_000);
    const key = scopedStorageKey("alo-local:private-focus", "a");
    for (const bad of [
      { endsAt: "future" },
      { endsAt: Infinity },
      { endsAt: now + 90 * 60_000 },
      {},
      null,
    ]) {
      assert.equal(isValidFocusState(bad, now), false);
      assert.deepEqual(normalizeFocusState(bad, now), stopFocus());
      assert.equal(importLocalData({ entries: { [key]: bad } }, storage).skipped, 1);
    }
    assert.equal(
      importLocalData({ entries: { [key]: { ...state, extra: "synthetic" } } }, storage).imported,
      1,
    );
    assert.deepEqual(exportLocalData(storage).entries[key], state);
  } finally {
    setAloOwner(null);
  }
});
