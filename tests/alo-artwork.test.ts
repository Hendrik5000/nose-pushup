import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(file, "utf8");

test("Alo artwork is decorative, original inline vector content without external loads", () => {
  const component = read("src/components/alo/AloArtwork.tsx");
  assert.match(component, /"alo-artwork", className/);
  assert.match(component, /aria-hidden="true"/);
  assert.match(component, /viewBox="0 0 48 40"/);
  assert.match(component, /focusable="false"/);
  assert.match(component, /fallback/);
  assert.doesNotMatch(component, /https?:|<image\b|<foreignObject\b|<script\b|fetch\(/);
  for (const id of [
    "mira",
    "nexus",
    "gta6",
    "neonhain-city-drive",
    "chess",
    "search",
    "capture",
    "postfach",
  ]) {
    assert.ok(component.includes(`case "${id}":`), id);
  }
});

test("library artwork and the separate Mira dock mark preserve app navigation", () => {
  const shell = read("src/components/alo/AloMobileShell.tsx");
  const games = read("src/routes/_authenticated/games.tsx");
  const tools = read("src/routes/_authenticated/tools.tsx");
  const libraryStart = shell.indexOf('aria-label="Alle Alo-Apps"');
  const library = shell.slice(libraryStart, shell.indexOf("</nav>", libraryStart));
  assert.match(library, /section.apps.map\(\(app\)/);
  const tile = shell.slice(shell.indexOf("const libraryTile"), shell.indexOf("const appsIn"));
  assert.match(tile, /<a\s+href=\{app.href\}/);
  assert.match(tile, /<AppPicture app=\{app\}/);
  assert.match(shell, /<AppIcon id=\{app.id\} Icon=\{app.Icon\}/);
  assert.match(shell, /app.id === "mira" \? <MiraMark \/> : <app.Icon/);
  assert.match(
    shell,
    /aria-label=\{\s*pins.includes\(app.id\)[\s\S]*?app.label \+ " ist bereits im Dock; zum Verschieben ziehen"[\s\S]*?app.label \+ " ins Dock ziehen oder hinzufügen"/,
  );
  assert.match(shell, /onPointerDown=\{\(e\) => grab\(e, app.id\)\}/);
  assert.match(games, /<GameCover id=\{entry.game\}/);
  assert.match(games, /search=\{\{ game: entry.game \}\}/);
  assert.match(tools, /<AppIcon id=\{id\} Icon=\{Icon\}/);
  assert.match(tools, /onClick=\{onToggle \?\? \(\(\) => open\(id\)\)\}/);
  assert.match(
    tools,
    /onToggle=\{editingFavorites \? \(\) => toggleFavorite\(id\) : undefined\}/,
  );
});

test("settings and marketplace use illustrations without changing official actions or custom icons", () => {
  const settings = read("src/components/settings/SettingsCategoryRow.tsx");
  const market = read("src/components/marketplace/MarketplaceAppCatalog.tsx");
  assert.match(settings, /<AloArtwork/);
  assert.match(settings, /params=\{\{ category: categoryId \}\}/);
  assert.match(market, /Object.hasOwn\(officialArtwork, plugin.id\)/);
  assert.match(market, /fallback=\{<Icon aria-hidden="true" \/>\}/);
  assert.doesNotMatch(market, /onInstall\(plugin.id, plugin.name\)/);
  assert.match(market, /onInstall\(selected.id, selected.name\)/);
  assert.ok(
    market.indexOf("describeMarketplacePermissions(selected)") <
      market.indexOf("onInstall(selected.id, selected.name)"),
  );
  assert.match(market, /marketplaceDisplayApps\(plugins, installedIds, false\)/);
});
