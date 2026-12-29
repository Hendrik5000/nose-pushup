import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  getInterestRecommendations,
  marketplaceInterestsKey,
  normalizeMarketplaceInterests,
  readMarketplaceInterests,
  toggleMarketplaceInterest,
  writeMarketplaceInterests,
} from "../src/lib/marketplace-interests.ts";

test("interests are explicit, bounded and account-specific", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  assert.deepEqual(normalizeMarketplaceInterests(["games", "games", "unknown", "fitness"]), [
    "fitness",
    "games",
  ]);
  assert.equal(writeMarketplaceInterests(storage, "account-a", ["games"]), true);
  assert.deepEqual(readMarketplaceInterests(storage, "account-a"), ["games"]);
  assert.deepEqual(readMarketplaceInterests(storage, "account-b"), []);
  assert.notEqual(marketplaceInterestsKey("account-a"), marketplaceInterestsKey("account-b"));
  assert.equal(writeMarketplaceInterests(storage, null, ["games"]), false);
  assert.deepEqual(toggleMarketplaceInterest(["games"], "games"), []);
  assert.equal(writeMarketplaceInterests(storage, "account-a", []), true);
  assert.deepEqual(readMarketplaceInterests(storage, "account-a"), []);
});
test("recommendations only select matching, supplied real app entries", () => {
  const available = [
    { id: "alo-grid-defense" },
    { id: "alo-admin" },
    { id: "alo-football" },
    { id: "unregistered" },
  ];
  assert.deepEqual(getInterestRecommendations(available, ["games", "fitness"]), [
    available[0],
    available[2],
  ]);
  assert.deepEqual(getInterestRecommendations(available, ["organize"]), []);
  assert.deepEqual(getInterestRecommendations(available, []), []);
});
test("storage corruption and unavailable storage fail safely", () => {
  const invalid = {
    getItem: () => "{",
    setItem: () => {
      throw Error("blocked");
    },
  };
  assert.deepEqual(readMarketplaceInterests(invalid, "account-a"), []);
  assert.equal(writeMarketplaceInterests(invalid, "account-a", ["fitness"]), false);
  assert.deepEqual(readMarketplaceInterests(null, "account-a"), []);
});
test("catalog keeps the existing default and uses only discovery apps for personalized suggestions", () => {
  const source = readFileSync(
    new URL("../src/components/marketplace/MarketplaceAppCatalog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /getInterestRecommendations\(discoveryPlugins, interests\)/);
  assert.match(source, /getMarketplaceCollectionPlugins\(/);
  assert.match(source, /aria-pressed=\{interests.includes\(id\)\}/);
  assert.match(source, /Keine weiteren passenden Apps/);
});
