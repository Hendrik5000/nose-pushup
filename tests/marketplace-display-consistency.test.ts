import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MARKETPLACE_CATALOG } from "../src/lib/marketplace";
import { MARKETPLACE_ICON_COMPONENTS } from "../src/components/marketplace/MarketplaceIcon";

// Alo 1.235 (Notion Item 13, Rest): „App-Icons, Vorschauen und
// Installationszustände konsistent darstellen" — der Bestand löst das
// konstruktiv (typsichere Icon-Registry, gemeinsame Display-Regel
// manifestName ?? manifest.name). Dieser Test verankert die Konsistenz.

test("jede Katalog-App hat ein registriertes Icon und eindeutige Metadaten", () => {
  const ids = MARKETPLACE_CATALOG.map((plugin) => plugin.id);
  assert.equal(new Set(ids).size, ids.length, "Katalog-IDs müssen eindeutig sein");
  for (const plugin of MARKETPLACE_CATALOG) {
    assert.ok(plugin.name.trim().length > 0, `${plugin.id} braucht einen Namen`);
    assert.ok(
      MARKETPLACE_ICON_COMPONENTS[plugin.icon] !== undefined,
      `Icon ${plugin.icon} von ${plugin.id} fehlt in der Icon-Registry`,
    );
  }
});

test("Icon-Registry deckt jeden deklarierten MarketplaceIconId-Typ ab", () => {
  // Die Registry ist per `satisfies Record<MarketplaceIconId, LucideIcon>`
  // typsicher; dieser Laufzeit-Check stellt sicher, dass kein Eintrag auf
  // undefined zeigt (sonst würde MarketplaceIcon crashes liefern).
  for (const [iconId, component] of Object.entries(MARKETPLACE_ICON_COMPONENTS)) {
    assert.ok(component, `Icon-Komponente für ${iconId} fehlt`);
  }
});

test("Home-Tiles und Marketplace-Detailansicht nutzen dieselbe Anzeige-Regel für Namen und Icons", () => {
  const home = readFileSync("src/routes/_authenticated/index.tsx", "utf8");
  const detail = readFileSync("src/components/marketplace/MarketplaceCustomApps.tsx", "utf8");
  // Gemeinsame Display-Regel: lokaler Anzeigename (Umbenennen) schlägt Manifest-Namen.
  assert.match(home, /install\.manifestName \?\? `Alo-App \$\{install\.appId\.slice\(0, 8\)\}`/);
  assert.match(detail, /installed\?\.manifestName \?\? selectedApp\.manifest\.name/);
  assert.match(detail, /installed\.manifestName \?\? selectedApp\.manifest\.name/);
  // Gemeinsamer Icon-Fallback für installierte Apps.
  assert.match(home, /tile\.install\.icon \?\? "hub"/);
  assert.match(home, /runningInstall\.icon \?\? "hub"/);
  // Katalog-Icons gehen in Katalog und Detail über dieselbe Registry.
  const catalog = readFileSync("src/components/marketplace/MarketplaceAppCatalog.tsx", "utf8");
  assert.match(catalog, /MARKETPLACE_ICON_COMPONENTS\[plugin\.icon\]/);
  assert.match(home, /MarketplaceIcon icon=\{tile\.icon\}/);
});
