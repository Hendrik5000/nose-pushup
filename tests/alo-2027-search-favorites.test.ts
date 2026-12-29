import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  normalizeSearchFavorites,
  readSearchFavorites,
  resolveSearchFavorites,
  searchFavoriteKey,
  toggleSearchFavorite,
} from "../src/lib/alo-search-favorites.ts";
const entries = [
  { id: "alo-mira", source: "App", path: "/ai", text: "Public" },
  { id: "alo-admin", source: "App", path: "/admin", text: "Admin" },
];
test("pins store only fixed catalogue identity, remain account-bound, and can be removed", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  const added = toggleSearchFavorite(storage, "a", entries[0], entries);
  assert.deepEqual(added.keys, [searchFavoriteKey(entries[0])]);
  assert.deepEqual(resolveSearchFavorites(readSearchFavorites(storage, "a", entries), entries), [
    entries[0],
  ]);
  assert.deepEqual(readSearchFavorites(storage, "b", entries), []);
  assert.ok([...values.values()].every((value) => !value.includes("Public")));
  assert.deepEqual(toggleSearchFavorite(storage, "a", entries[0], entries).keys, []);
});
test("private lookalike or privileged entry cannot be pinned; unavailable entries disappear", () => {
  const storage = {
    getItem: () => null,
    setItem: () => {
      throw Error("unexpected write");
    },
  };
  assert.match(
    toggleSearchFavorite(storage, "a", { ...entries[0], text: "SECRET" }, entries).error ?? "",
    /Nur Katalogtreffer/,
  );
  assert.match(
    toggleSearchFavorite(storage, "a", entries[1], entries).error ?? "",
    /Nur Katalogtreffer/,
  );
  assert.deepEqual(
    normalizeSearchFavorites([searchFavoriteKey(entries[1]), "unknown"], entries),
    [],
  );
  assert.deepEqual(resolveSearchFavorites([searchFavoriteKey(entries[0])], []), []);
});
test("pin view uses catalogue data without searching private contents", () => {
  const source = readFileSync(
    new URL("../src/components/alo/GlobalSearch.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /resolveSearchFavorites\(favorites, PUBLIC_HITS\)/);
  assert.match(source, /showingPins\s*\? pinnedHits/);
  assert.match(source, /pinnableCatalogue\(PUBLIC_HITS\).includes\(h\)/);
  assert.match(source, /getAloOwnerEpoch\(\) !== favoriteEpoch/);
});
