import assert from "node:assert/strict";
import { marketRemote, readManifest } from "./market-data.ts";
import { searchMarketplaceApps } from "./marketplace-search.ts";
import { parseCalculatorNumber, parseCalculatorExpression } from "./marketplace-calculator.ts";
import {
  BUNDLED_MARKETPLACE_CATALOG as apps,
  MARKETPLACE_INTERESTS,
  toggleMarketplaceInterest,
} from "./catalog.ts";
const interest = MARKETPLACE_INTERESTS[0].id;
assert.deepEqual(toggleMarketplaceInterest(toggleMarketplaceInterest([], interest), interest), []);
assert.equal(searchMarketplaceApps(apps, "grid Defense")[0].name, "Grid Defense");
assert.equal(parseCalculatorNumber("2,5"), 2.5);
assert.equal(parseCalculatorNumber("1+1"), null);
assert.throws(() => parseCalculatorExpression({ input: "missing" }, ["x"]));
const manifest = {
  schemaVersion: 1,
  name: "Probe",
  description: "App",
  blocks: [{ type: "script" }, { type: "timer", title: "Test", seconds: 20 }],
};
assert.equal(readManifest(manifest).blocks[0], null);
assert.equal(readManifest(manifest).blocks[1].seconds, 20);
assert.equal(readManifest({ ...manifest, schemaVersion: 9 }), null);
let id = "me";
const db = {
  auth: { getSession: async () => ({ data: { session: { user: { id } } } }) },
  rpc: async (name) => {
    assert.equal(name, "has_global_role");
    return { data: false };
  },
  from() {
    return this;
  },
  select() {
    return this;
  },
  order() {
    return this;
  },
  limit: async () => ({
    data: ["me", "stranger", "friend"].map((sharer_id) => ({ sharer_id, id: sharer_id, manifest })),
  }),
};
assert.deepEqual(await marketRemote(db, id, false), []);
const contacts = async () => [{ id: "friend" }, { id: "me" }];
assert.deepEqual(
  (await marketRemote(db, id, true, contacts)).map((x) => x.id),
  ["share.friend"],
);
await assert.rejects(
  marketRemote(db, id, true, async () => {
    id = "other";
    return contacts();
  }),
  /Konto/,
);
console.log("Marketplace permissions, manifests, search, interests and calculator passed");
import { gameShelf, filterGamesByInput } from "./game-shelf.ts";
import { marketColors } from "./market-style.ts";
const entries = [
  { game: "a", inputs: ["touch"] },
  { game: "b", inputs: ["keyboard", "touch"] },
  { game: "c", inputs: ["touch"] },
];
const store = {
  favorites: ["c"],
  lastPlayed: { a: "2026-01-01", b: "2026-01-02", c: "2040-01-01" },
};
assert.deepEqual(gameShelf(entries, store, "favorites"), [entries[2]]);
assert.deepEqual(gameShelf(entries, store, "all"), [entries[2], entries[0], entries[1]]);
assert.deepEqual(gameShelf(entries, store, "recent", Date.parse("2027-01-01")), [
  entries[1],
  entries[0],
]);
assert.deepEqual(filterGamesByInput(entries, "keyboard"), [entries[1]]);
assert.deepEqual(filterGamesByInput(entries, "controller"), []);
for (let i = -1; i < 32; i++)
  for (const light of [true, false]) {
    const { icon, tile } = marketColors(i, light);
    for (const color of [...icon, ...tile]) assert.match(color, /^#[a-f0-9]{6}$/);
    assert.equal(tile[1], light ? "#ffffff" : "#171717");
  }
console.log("Shelf sorting, input filters and marketplace colors passed");
