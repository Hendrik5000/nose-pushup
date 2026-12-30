import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

test("the marketplace detail page shows one explicitly stylized artwork preview", () => {
  const root = process.cwd();
  const catalog = readFileSync(
    resolve(root, "src/components/marketplace/MarketplaceAppCatalog.tsx"),
    "utf8",
  );
  assert.match(catalog, /Stilisierte Vorschau von \$\{selected\.name\}/);
  assert.match(catalog, /aria-label=\{`Stilisierte Vorschau von[^`]*keine echten Screenshots`\}/);
  assert.match(catalog, /<AppIcon plugin=\{selected\} size="cover" \/>/);
  const preview = catalog.slice(
    catalog.indexOf('className="alo-marketplace-preview'),
    catalog.indexOf("</section>", catalog.indexOf('className="alo-marketplace-preview')) +
      "</section>".length,
  );
  assert.doesNotMatch(preview, /bg-gradient|describeMarketplacePermissions/);
  assert.match(catalog, /describeMarketplacePermissions\(selected\)/);
  assert.match(catalog, /Stilisierte Darstellung — Alo-Apps nutzen keine externen Screenshots\./);
});

test("mobile marketplace filters, row actions and the installed view meet 44px touch targets", () => {
  const root = process.cwd();
  const catalog = readFileSync(
    resolve(root, "src/components/marketplace/MarketplaceAppCatalog.tsx"),
    "utf8",
  );
  const mobileFilterNav = catalog.match(
    /<nav\s+className="alo-marketplace-categories[^"]*"[\s\S]*?<\/nav>/,
  );
  assert.ok(mobileFilterNav, "mobile marketplace filters should be present");
  assert.match(mobileFilterNav[0], /min-h-11/);
  assert.doesNotMatch(mobileFilterNav[0], /min-h-10/);

  assert.match(catalog, /const rowAction =\s*"inline-flex min-h-11/);
  const css = readFileSync(
    resolve(root, "src/components/marketplace/marketplace-compact.css"),
    "utf8",
  );
  assert.match(css, /\.alo-marketplace-install-filter \{[^}]*min-height: 44px/);
});

test("the marketplace detail page suggests similar apps of the same category", () => {
  const root = process.cwd();
  const catalog = readFileSync(
    resolve(root, "src/components/marketplace/MarketplaceAppCatalog.tsx"),
    "utf8",
  );
  assert.match(catalog, /similarApps/);
  assert.match(catalog, /plugin\.category === selected\.category && plugin\.id !== selected\.id/);
  assert.match(catalog, /Ähnliche Apps/);
  assert.match(catalog, /similarApps\.map\(DiscoverCard\)/);
  assert.match(
    catalog,
    /const DiscoverCard = \(plugin: MarketplacePluginManifest, index: number\)/,
  );
});

test("the list opens details without installing and shows permissions before confirmation", () => {
  const root = process.cwd();
  const catalog = readFileSync(
    resolve(root, "src/components/marketplace/MarketplaceAppCatalog.tsx"),
    "utf8",
  );
  const marketplaceRoute = readFileSync(resolve(root, "src/routes/marketplace.tsx"), "utf8");
  assert.match(catalog, /onInstall: \(pluginId: string, name: string\) => boolean/);
  assert.match(catalog, /\{enabled \? "Deaktivieren" : "Aktivieren"\}/);
  const listRowStart = catalog.indexOf("const ListRow");
  const listRowEnd = catalog.indexOf("\n\n  return (", listRowStart);
  assert.ok(listRowStart >= 0 && listRowEnd > listRowStart);
  assert.doesNotMatch(
    catalog.slice(listRowStart, listRowEnd),
    /onInstall|onToggle|enabledPluginIds/,
  );
  assert.match(
    catalog.slice(listRowStart, listRowEnd),
    /onClick=\{\(\) => showDetails\(plugin\.id\)\}/,
  );
  const permissions = catalog.indexOf("describeMarketplacePermissions(selected)");
  const action = catalog.indexOf("onInstall(selected.id, selected.name)");
  assert.ok(permissions >= 0 && action > permissions, "permissions precede install confirmation");
  assert.match(marketplaceRoute, /onInstall=\{\(\) => false\}/);
  // One tap after the permissions: the app is stored as installed and switched on together.
  assert.match(
    marketplaceRoute,
    /return persist\(\s*enableMarketplacePlugin\(installMarketplacePlugin\(state, pluginId\), pluginId\)/,
  );
});

test("the marketplace catalog displays correctly encoded German copy", () => {
  const root = process.cwd();
  const catalog = readFileSync(
    resolve(root, "src/components/marketplace/MarketplaceAppCatalog.tsx"),
    "utf8",
  );
  const expectedCopy = [
    "Details öffnen",
    "Suche zurücksetzen",
    "Keine Alo-App passt zu „{query}“. Versuche einen anderen Begriff.",
    "Apps und Spiele entdecken",
    "Schon in Alo",
    "App öffnen",
    "Stilisierte Vorschau von ${selected.name} — keine echten Screenshots",
    "ausführbarer Plugin-Code",
  ];
  for (const copy of expectedCopy) {
    assert.ok(catalog.replace(/\s+/g, " ").includes(copy), `missing expected German copy: ${copy}`);
  }
  assert.doesNotMatch(catalog, /Ã|Â|\u00e2[\u0080-\u009f]/u);
});

test("catalog version is not a stored installed app version and preview precedes installation", () => {
  const catalog = readFileSync("src/components/marketplace/MarketplaceAppCatalog.tsx", "utf8");
  const route = readFileSync("src/routes/marketplace.tsx", "utf8");
  assert.match(catalog, /Katalogfassung \{selected.version\}/);
  assert.match(catalog, /Installierte App-Fassung wird nicht separat gespeichert/);
  assert.doesNotMatch(route, /Versions-Pins/);
  assert.ok(
    catalog.indexOf('className="alo-marketplace-preview') <
      catalog.indexOf("onInstall(selected.id, selected.name)"),
  );
});

test("removal requires current selected app confirmation and actual storage success", () => {
  const catalog = readFileSync("src/components/marketplace/MarketplaceAppCatalog.tsx", "utf8");
  const route = readFileSync("src/routes/marketplace.tsx", "utf8");
  assert.match(catalog, /installed && !builtIn && removalTarget === selected.id/);
  assert.match(catalog, /setRemovalTarget\(null\);[\s\S]*?setSelectedId\(id\)/);
  assert.match(catalog, /if \(onRemove\(selected.id, selected.name\)\)/);
  assert.match(catalog, /gespeicherte Spielstände und persönliche/);
  assert.match(route, /return persist\(\s*removeMarketplacePlugin/);
  assert.match(route, /onRemove=\{\(\) => false\}/);
});
