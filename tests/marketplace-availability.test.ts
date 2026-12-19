import assert from "node:assert/strict";
import test from "node:test";
import { MARKETPLACE_CATALOG } from "../src/lib/marketplace.ts";
import { marketplaceDisplayApps } from "../src/lib/marketplace-availability.ts";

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
