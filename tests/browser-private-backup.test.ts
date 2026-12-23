import assert from "node:assert/strict";
import test from "node:test";
import { setAloOwner } from "../src/lib/alo-store.ts";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope.ts";
import {
  exportLocalData,
  importLocalData,
  readLocal,
  writeLocal,
  hasLegacyBrowserExtras,
} from "../src/lib/local-store.ts";
import { emptyBrowserExtras } from "../src/lib/browser-extras.ts";
test("saved browser pages and their backups stay with the same account and backend", () => {
  const historical = JSON.stringify({
    ...emptyBrowserExtras(),
    startUrl: "https://example.test/old",
  });
  const values = new Map<string, string>([["alo-local:browser-extras", historical]]);
  const storage = {
    get length() {
      return values.size;
    },
    key: (i: number) => Array.from(values.keys())[i] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  const make = (name: string) => ({
    ...emptyBrowserExtras(),
    startUrl: "https://example.test/" + name,
  });
  try {
    setAloOwner("a");
    assert.equal(hasLegacyBrowserExtras(storage), true);
    assert.deepEqual(
      readLocal("browser-extras", emptyBrowserExtras(), storage),
      emptyBrowserExtras(),
    );
    assert.equal(writeLocal("browser-extras", make("a"), storage), true);
    const backup = exportLocalData(storage);
    const key = scopedStorageKey("alo-local:private-browser", "a");
    const wrongBackend = scopedStorageKey("alo-local:private-browser", "a", "other");
    assert.deepEqual(backup.entries, { [key]: make("a") });
    setAloOwner("b");
    assert.deepEqual(
      readLocal("browser-extras", emptyBrowserExtras(), storage),
      emptyBrowserExtras(),
    );
    assert.equal(writeLocal("browser-extras", make("b"), storage), true);
    assert.equal(importLocalData(backup, storage).skipped, 1);
    assert.equal(
      importLocalData({ entries: { "alo-local:browser-extras": make("a") } }, storage).skipped,
      1,
    );
    assert.equal(importLocalData({ entries: { [wrongBackend]: make("a") } }, storage).skipped, 1);
    assert.deepEqual(readLocal("browser-extras", {}, storage), make("b"));
    setAloOwner("a");
    assert.deepEqual(readLocal("browser-extras", {}, storage), make("a"));
    assert.equal(
      importLocalData(
        {
          entries: {
            [key]: { ...emptyBrowserExtras(), startUrl: "https://user:example@example.test" },
          },
        },
        storage,
      ).skipped,
      1,
    );
    assert.equal(importLocalData(backup, storage).imported, 1);
    assert.equal(values.get("alo-local:browser-extras"), historical);
    setAloOwner(null);
    assert.equal(
      Object.keys(exportLocalData(storage).entries).some((k) => k.includes("private-browser")),
      false,
    );
    assert.equal(
      Object.hasOwn(exportLocalData(storage).entries, "alo-local:browser-extras"),
      false,
    );
    assert.deepEqual(
      readLocal("browser-extras", emptyBrowserExtras(), storage),
      emptyBrowserExtras(),
    );
    assert.equal(writeLocal("browser-extras", make("b"), storage), false);
    assert.equal(
      importLocalData({ entries: { "alo-local:browser-extras": make("b") } }, storage).skipped,
      1,
    );
    assert.equal(values.get("alo-local:browser-extras"), historical);
    setAloOwner("a");
    values.set(key, "broken JSON");
    assert.equal(Object.hasOwn(exportLocalData(storage).entries, key), false);
  } finally {
    setAloOwner(null);
  }
});
