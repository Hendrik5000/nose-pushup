import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MARKETPLACE_CATALOG } from "../src/lib/marketplace";
import { getMarketplaceCollectionPlugins } from "../src/lib/marketplace-collections";
import { marketplaceDisplayApps } from "../src/lib/marketplace-availability";
import { marketplaceTagline } from "../src/lib/marketplace-taglines";

const catalog = readFileSync("src/components/marketplace/MarketplaceAppCatalog.tsx", "utf8");

test("every catalogue app has a short line that says what it is for", () => {
  for (const plugin of MARKETPLACE_CATALOG) {
    const line = marketplaceTagline(plugin);
    assert.ok(line.length >= 5 && line.length <= 60, `${plugin.id}: ${line}`);
    assert.doesNotMatch(line, /^Öffnet /, plugin.id);
  }
  const byId = new Map(MARKETPLACE_CATALOG.map((plugin) => [plugin.id, plugin]));
  assert.equal(marketplaceTagline(byId.get("alo-kupferkern")!), "Energiepfad-Puzzle");
});

test("recommendations come from the whole catalogue, because Alo contains all of them", () => {
  const discovery = marketplaceDisplayApps(MARKETPLACE_CATALOG, new Set(), false);
  assert.deepEqual(getMarketplaceCollectionPlugins(discovery, "recommended"), []);
  assert.match(catalog, /activeCollection === "recommended" \? plugins : availablePlugins/);
});

test("the start view claims no popularity or personal suggestions without data", () => {
  assert.doesNotMatch(catalog, /Beliebt|Vorschläge für dich/);
});

test("shared dialogs give the focus back to what opened them", () => {
  for (const name of ["dialog", "sheet", "alert-dialog"]) {
    const source = readFileSync(`src/components/ui/${name}.tsx`, "utf8");
    assert.match(source, /const focus = useReturnFocus\(props\);/, name);
    assert.match(source, /\{\.\.\.props\}\s*\{\.\.\.focus\}/, name);
  }
});
