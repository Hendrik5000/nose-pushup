import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { toggleWatchlist } from "../src/lib/extras-stores.ts";
import { engagementKey, readEngagement, writeEngagement } from "../src/lib/private-engagement.ts";

test("wishlist is personal, survives reload and changes without affecting account B", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  const initial = readEngagement("marketplace-extras", "account-a", storage);
  const added = toggleWatchlist(initial, "alo-chess");
  assert.notEqual(typeof added, "string");
  if (typeof added === "string") throw Error(added);
  assert.equal(writeEngagement("marketplace-extras", "account-a", added, storage), true);
  assert.deepEqual(readEngagement("marketplace-extras", "account-a", storage).watchlist, [
    "alo-chess",
  ]);
  assert.deepEqual(readEngagement("marketplace-extras", "account-b", storage).watchlist, []);
  assert.notEqual(
    engagementKey("marketplace-extras", "account-a"),
    engagementKey("marketplace-extras", "account-b"),
  );
  const removed = toggleWatchlist(
    readEngagement("marketplace-extras", "account-a", storage),
    "alo-chess",
  );
  if (typeof removed === "string") throw Error(removed);
  assert.equal(writeEngagement("marketplace-extras", "account-a", removed, storage), true);
  assert.deepEqual(readEngagement("marketplace-extras", "account-a", storage).watchlist, []);
  assert.equal(writeEngagement("marketplace-extras", null, added, storage), false);
});
test("wishlist is collapsed, uses a dedicated label namespace, and hides installed apps", () => {
  const source = readFileSync(
    new URL("../src/components/marketplace/MarketplaceAppCatalog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /<details className="alo-catalog-disclosure group[^"]*rounded-2xl[^"]*">\s*<summary\s+ref=\{watchlistSummary\}/,
  );
  assert.match(source, /mpExtras\.watchlist\.flatMap/);
  assert.match(source, /discoveryPlugins\.find\(\(entry\) => entry\.id === id\)/);
  assert.match(source, /inWatchlist \? "wish-" : ""/);
  assert.match(source, /Von Merkliste entfernen/);
  assert.match(source, /watchlistSummary\.current\?\.focus/);
  assert.match(source, /event\.key === key \|\| event\.key === null/);
  assert.match(source, /window\.removeEventListener\("storage", onStorage\)/);
});
