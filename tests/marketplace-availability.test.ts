import assert from "node:assert/strict";
import test from "node:test";
import { MARKETPLACE_CATALOG } from "../src/lib/marketplace.ts";
import {
  marketplaceDisplayApps,
  marketplaceInstalledApps,
} from "../src/lib/marketplace-availability.ts";

test("the marketplace hides installed and directly available apps, unless shown by request", () => {
  const localIds = new Set(["alo-grid-defense"]);
  const visible = new Set(
    marketplaceDisplayApps(MARKETPLACE_CATALOG, localIds, false).map((p) => p.id),
  );
  for (const id of ["alo-mira", "alo-nexus-chat", "alo-settings", "alo-grid-defense"]) {
    assert.equal(visible.has(id), false, id);
  }
  assert.equal(visible.has("alo-kupferkern"), true);
  assert.equal(
    marketplaceDisplayApps(MARKETPLACE_CATALOG, localIds, true).length,
    MARKETPLACE_CATALOG.length,
  );
});

test("discovery and explicit installed management are disjoint, including direct coach and legacy football", () => {
  const localIds = new Set(["alo-grid-defense", "alo-today"]);
  const discovery = marketplaceDisplayApps(MARKETPLACE_CATALOG, localIds, false);
  const management = marketplaceInstalledApps(MARKETPLACE_CATALOG, localIds);
  const visible = new Set(discovery.map((plugin) => plugin.id));
  const installed = new Set(management.map((plugin) => plugin.id));
  for (const id of [
    "alo-mira",
    "alo-grid-defense",
    "alo-today",
    "alo-smart-coach",
  ]) {
    assert.equal(visible.has(id), false, id);
    assert.equal(installed.has(id), true, id);
  }
  assert.equal(visible.has("alo-kupferkern"), true);
  assert.equal(installed.has("alo-kupferkern"), false);
  assert.equal(visible.has("alo-football"), false);
  assert.equal(installed.has("alo-football"), false);
  assert.equal(discovery.length + management.length, MARKETPLACE_CATALOG.length - 1);
  assert.equal(
    marketplaceInstalledApps(MARKETPLACE_CATALOG, new Set(["alo-football"])).some(
      (plugin) => plugin.id === "alo-football",
    ),
    true,
  );
  assert.equal(
    discovery.some((plugin) => installed.has(plugin.id)),
    false,
  );
});
