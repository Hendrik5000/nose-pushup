import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALO_LIBRARY_QUERY_LIMIT,
  readLibraryQuery,
  saveLibraryQuery,
} from "../src/lib/alo-library-search";

test("the app search returns to the previous query in the same tab, not another account", () => {
  const cache = new Map<string, string>();
  const storage = {
    getItem: (key: string) => cache.get(key) ?? null,
    setItem: (key: string, value: string) => {
      cache.set(key, value);
    },
    removeItem: (key: string) => {
      cache.delete(key);
    },
  };
  saveLibraryQuery(storage, "hendrik", "Übungen");
  saveLibraryQuery(storage, "guest", "Wecker");
  assert.equal(readLibraryQuery(storage, "hendrik"), "Übungen");
  assert.equal(readLibraryQuery(storage, "guest"), "Wecker");
  saveLibraryQuery(storage, "hendrik", "  ");
  assert.equal(readLibraryQuery(storage, "hendrik"), "");
  assert.equal(readLibraryQuery(storage, "guest"), "Wecker");
  saveLibraryQuery(storage, "guest", "a".repeat(ALO_LIBRARY_QUERY_LIMIT + 10));
  assert.equal(readLibraryQuery(storage, "guest").length, ALO_LIBRARY_QUERY_LIMIT);
});

test("disabled storage does not prevent app search from running", () => {
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readLibraryQuery(blocked, "guest"), "");
  assert.doesNotThrow(() => saveLibraryQuery(blocked, "guest", "Mira"));
});

test("app queries handle German umlauts, missing and swapped letters, and descriptive terms", async () => {
  const { matchesLibraryQuery } = await import("../src/lib/alo-library-search");
  assert.ok(matchesLibraryQuery("Uebungen", "Übungen"));
  assert.ok(matchesLibraryQuery("  ubungen ", "Übungen"));
  assert.ok(matchesLibraryQuery("Mria", "Mira"));
  assert.ok(matchesLibraryQuery("Weckr", "Wecker"));
  assert.ok(matchesLibraryQuery("private git", "Alo Leitstelle", "Private GitHub-Übersicht"));
  assert.equal(matchesLibraryQuery("Mi", "Sport"), false);
  assert.equal(matchesLibraryQuery("Saison", "Wecker"), false);
  assert.equal(matchesLibraryQuery("training kfz", "Training"), false);
});
