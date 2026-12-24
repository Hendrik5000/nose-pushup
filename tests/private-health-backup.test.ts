import assert from "node:assert/strict";
import test from "node:test";
import { setAloOwner } from "../src/lib/alo-store.ts";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope.ts";
import {
  exportLocalData,
  hasLegacyPrivateHealthData,
  importLocalData,
  readLocal,
  removeLocal,
  writeLocal,
} from "../src/lib/local-store.ts";

test("private health backups never read or write another account or historical unowned records", () => {
  const values = new Map<string, string>([["alo-local:sleep-log", '{"historical":true}']]);
  let fail = false;
  const storage = {
    get length() {
      return values.size;
    },
    key: (i: number) => Array.from(values.keys())[i] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (fail) throw Error("quota");
      values.set(key, value);
    },
    removeItem: (key: string) => {
      if (fail) throw Error("blocked");
      values.delete(key);
    },
  };
  const date = "2026-12-23";
  const sleepA = { [date]: { date, hours: 8, quality: 4 } };
  const sleepB = { [date]: { date, hours: 7, quality: 3 } };
  const otherBackendKey = scopedStorageKey("alo-local:private-health", "a", "other") + ":sleep-log";
  values.set(otherBackendKey, JSON.stringify(sleepB));
  try {
    setAloOwner("a");
    assert.equal(hasLegacyPrivateHealthData(storage), true);
    assert.deepEqual(readLocal("sleep-log", {}, storage), {});
    assert.equal(writeLocal("sleep-log", sleepA, storage), true);
    assert.equal(writeLocal("habits", { habits: [], checks: {} }, storage), true);
    assert.equal(writeLocal("weight-goal", null, storage), true);
    assert.equal(writeLocal("rep-tests", [], storage), true);
    assert.equal(writeLocal("a11y-prefs", {}, storage), true);
    const backupA = exportLocalData(storage);
    assert.equal(Object.keys(backupA.entries).length, 5);
    assert.equal(Object.hasOwn(backupA.entries, "alo-local:sleep-log"), false);
    assert.equal(Object.hasOwn(backupA.entries, otherBackendKey), false);

    setAloOwner("b");
    assert.deepEqual(readLocal("sleep-log", {}, storage), {});
    assert.equal(writeLocal("sleep-log", sleepB, storage), true);
    const backupB = exportLocalData(storage);
    assert.equal(Object.keys(backupB.entries).length, 2);
    assert.deepEqual(importLocalData(backupA, storage), { imported: 1, skipped: 4, error: null });
    assert.deepEqual(readLocal("sleep-log", {}, storage), sleepB);
    assert.equal(
      importLocalData({ entries: { "alo-local:sleep-log": sleepA } }, storage).skipped,
      1,
    );
    assert.equal(importLocalData({ entries: { [otherBackendKey]: sleepA } }, storage).skipped, 1);

    setAloOwner("a");
    assert.deepEqual(readLocal("sleep-log", {}, storage), sleepA);
    const ownKey = scopedStorageKey("alo-local:private-health", "a") + ":sleep-log";
    assert.equal(importLocalData({ entries: { [ownKey]: null } }, storage).skipped, 1);
    assert.deepEqual(readLocal("sleep-log", {}, storage), sleepA);
    fail = true;
    assert.equal(writeLocal("sleep-log", sleepB, storage), false);
    assert.equal(removeLocal("sleep-log", storage), false);
    assert.deepEqual(readLocal("sleep-log", {}, storage), sleepA);
    fail = false;
    assert.equal(removeLocal("sleep-log", storage), true);
    assert.deepEqual(importLocalData(backupA, storage), { imported: 5, skipped: 0, error: null });
    assert.deepEqual(readLocal("sleep-log", {}, storage), sleepA);
    assert.equal(values.get("alo-local:sleep-log"), '{"historical":true}');

    setAloOwner(null);
    assert.equal(
      Object.keys(exportLocalData(storage).entries).some((key) => key.includes("private-health")),
      false,
    );
    assert.equal(Object.hasOwn(exportLocalData(storage).entries, "alo-local:sleep-log"), false);
    assert.deepEqual(readLocal("sleep-log", {}, storage), {});
    assert.equal(writeLocal("sleep-log", sleepB, storage), false);
    assert.equal(removeLocal("sleep-log", storage), false);
    assert.equal(
      importLocalData({ entries: { "alo-local:sleep-log": sleepB } }, storage).skipped,
      1,
    );
    assert.equal(values.get("alo-local:sleep-log"), '{"historical":true}');
    setAloOwner("a");
    values.set(ownKey, "broken JSON");
    assert.equal(Object.hasOwn(exportLocalData(storage).entries, ownKey), false);
  } finally {
    setAloOwner(null);
  }
});
