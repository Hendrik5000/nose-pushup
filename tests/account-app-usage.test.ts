import assert from "node:assert/strict";
import test from "node:test";
import { recordAccountAppVisit } from "../src/lib/account-app-usage.ts";
import { emptyUsageStore, trackAppOpen } from "../src/lib/alo-preferences.ts";
import { setAloOwner } from "../src/lib/alo-store.ts";
import {
  exportLocalData,
  hasLegacyUsage,
  importLocalData,
  readLocal,
  writeLocal,
  type StorageLike,
} from "../src/lib/local-store.ts";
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

test("usage counts app entries only for the authenticated account, not nested routes or repeated effects", () => {
  const storage = memory();
  const old = JSON.stringify({ opens: { health: 99 }, firstOpenedAt: {} });
  storage.setItem("alo-local:usage", old);
  try {
    setAloOwner("a");
    assert.ok(hasLegacyUsage(storage));
    let visit = recordAccountAppVisit(null, "a", "/health", storage);
    visit = recordAccountAppVisit(visit, "a", "/health/sleep", storage);
    visit = recordAccountAppVisit(visit, "a", "/health/sleep", storage);
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, { health: 1 });
    visit = recordAccountAppVisit(visit, "a", "/browser", storage);
    visit = recordAccountAppVisit(visit, "a", "/health", storage);
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, {
      health: 2,
      browser: 1,
    });
    const aBackup = exportLocalData(storage);
    setAloOwner("b");
    assert.equal(recordAccountAppVisit(visit, "a", "/health", storage), null);
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, {});
    visit = recordAccountAppVisit(visit, "b", "/ai", storage);
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, { mira: 1 });
    assert.equal(importLocalData(aBackup, storage).skipped, 1);
    assert.equal(
      importLocalData({ entries: { "alo-local:usage": JSON.parse(old) } }, storage).skipped,
      1,
    );
    const foreign = scopedStorageKey("alo-local:private-usage", "b", "other-backend");
    assert.equal(
      importLocalData({ entries: { [foreign]: emptyUsageStore() } }, storage).skipped,
      1,
    );
    assert.equal(Object.keys(exportLocalData(storage).entries).length, 1);
    setAloOwner("a");
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, {
      health: 2,
      browser: 1,
    });
    visit = recordAccountAppVisit(visit, "a", "/health", storage);
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, {
      health: 3,
      browser: 1,
    });
    setAloOwner(null);
    assert.equal(writeLocal("usage", emptyUsageStore(), storage), false);
    assert.deepEqual(readLocal("usage", emptyUsageStore(), storage).opens, {});
    assert.deepEqual(exportLocalData(storage).entries, {});
    assert.equal(storage.getItem("alo-local:usage"), old);
  } finally {
    setAloOwner(null);
  }
});

test("usage backup validates and normalizes values; bounded increments do not exceed cap", () => {
  const storage = memory();
  try {
    setAloOwner("a");
    const key = scopedStorageKey("alo-local:private-usage", "a");
    assert.equal(
      importLocalData({ entries: { [key]: { opens: { mira: -1 }, firstOpenedAt: {} } } }, storage)
        .skipped,
      1,
    );
    assert.equal(
      importLocalData({ entries: { [key]: { opens: { unknown: 1 }, firstOpenedAt: {} } } }, storage)
        .skipped,
      1,
    );
    assert.equal(
      importLocalData(
        { entries: { [key]: { opens: { mira: 1 }, firstOpenedAt: { mira: "not a date" } } } },
        storage,
      ).skipped,
      1,
    );
    const record = {
      opens: { mira: 1_000_000 },
      firstOpenedAt: { mira: "2026-01-01T12:00:00.000Z" },
    };
    assert.equal(
      importLocalData({ entries: { [key]: { ...record, privateText: "synthetic" } } }, storage)
        .imported,
      1,
    );
    assert.deepEqual(exportLocalData(storage).entries[key], record);
    assert.equal(trackAppOpen(record, "mira").opens.mira, 1_000_000);
  } finally {
    setAloOwner(null);
  }
});
