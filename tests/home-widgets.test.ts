import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  addHomeWidget,
  EMPTY_HOME_APP_HUB_SETTINGS,
  HOME_WIDGET_CATALOG,
  HOME_WIDGET_SIZE_CLASS_NAMES,
  HOME_WIDGET_SIZE_LABELS,
  HOME_WIDGET_SIZES,
  homeAppHubSettingsStorageKey,
  moveHomeWidget,
  parseHomeAppHubSettings,
  removeHomeWidget,
  saveHomeAppHubSettings,
  setHomeWidgetSize,
} from "@/lib/home-app-hub";

const repoRoot = resolve(import.meta.dirname, "..");
const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(repoRoot, relativePath), "utf8");

class MemoryStorage {
  private readonly entries = new Map<string, string>();
  getItem(key: string) {
    return this.entries.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.entries.set(key, value);
  }
}

test("Home widgets can be added, reordered, resized, and removed with validation", () => {
  const added = addHomeWidget(EMPTY_HOME_APP_HUB_SETTINGS, "health-today");
  assert.deepEqual(added.widgetOrder, ["health-today"]);
  const second = addHomeWidget(added, "nexus-unread");
  assert.deepEqual(second.widgetOrder, ["health-today", "nexus-unread"]);
  assert.deepEqual(addHomeWidget(second, "health-today").widgetOrder, second.widgetOrder);

  const moved = moveHomeWidget(second, "health-today", 1);
  assert.deepEqual(moved.widgetOrder, ["nexus-unread", "health-today"]);
  assert.deepEqual(moveHomeWidget(moved, "health-today", 1).widgetOrder, moved.widgetOrder);
  assert.throws(() => moveHomeWidget(second, "health-today", 2 as -1), /richtung/i);

  const wide = setHomeWidgetSize(second, "health-today", "wide");
  assert.deepEqual(wide.widgetSizes, { "health-today": "wide" });
  const narrow = setHomeWidgetSize(wide, "health-today", "small");
  assert.deepEqual(narrow.widgetSizes, {});
  assert.throws(() => setHomeWidgetSize(second, "ai-status", "wide"), /nicht hinzugefügt/i);
  assert.throws(() => setHomeWidgetSize(second, "health-today", "huge"), /widget-größe/i);

  const removed = removeHomeWidget(wide, "health-today");
  assert.deepEqual(removed.widgetOrder, ["nexus-unread"]);
  assert.deepEqual(removed.widgetSizes, {});
  assert.throws(() => addHomeWidget(EMPTY_HOME_APP_HUB_SETTINGS, "made-up"), /unbekannt/i);
});

test("Widget settings reject unknown ids, duplicates, and overflow, and migrate v3 layouts loss-free", () => {
  assert.throws(
    () =>
      parseHomeAppHubSettings({
        ...EMPTY_HOME_APP_HUB_SETTINGS,
        widgetOrder: ["made-up"],
      }),
    /widget/i,
  );
  assert.throws(
    () =>
      parseHomeAppHubSettings({
        ...EMPTY_HOME_APP_HUB_SETTINGS,
        widgetOrder: ["ai-status", "ai-status"],
      }),
    /doppelt/i,
  );
  assert.throws(
    () =>
      parseHomeAppHubSettings({
        ...EMPTY_HOME_APP_HUB_SETTINGS,
        widgetSizes: { "made-up": "wide" },
      }),
    /widget-größe/i,
  );

  const migrated = parseHomeAppHubSettings({
    schemaVersion: 3,
    order: ["mira"],
    nameOverrides: {},
    background: { kind: "none" },
    favorites: ["mira"],
    collapsedGroups: [],
    tileSizes: { mira: "large" },
  });
  assert.equal(migrated.schemaVersion, 4);
  assert.deepEqual(migrated.tileSizes, { mira: "large" });
  assert.deepEqual(migrated.widgetOrder, []);
  assert.deepEqual(migrated.widgetSizes, {});

  const storage = new MemoryStorage();
  saveHomeAppHubSettings(
    storage,
    "user-a",
    addHomeWidget(EMPTY_HOME_APP_HUB_SETTINGS, "ai-status"),
  );
  const raw = storage.getItem(homeAppHubSettingsStorageKey("user-a"));
  assert.ok(raw);
  const loaded = parseHomeAppHubSettings(JSON.parse(raw));
  assert.deepEqual(loaded.widgetOrder, ["ai-status"]);
});

test("Widget catalog, sizes, and labels stay consistent", () => {
  const ids = HOME_WIDGET_CATALOG.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const expected of [
    "health-today",
    "fitness-week",
    "nexus-unread",
    "ai-status",
    "installed-apps",
  ]) {
    assert.ok(ids.includes(expected), `catalog must contain ${expected}`);
  }
  for (const widget of HOME_WIDGET_CATALOG) {
    assert.ok(widget.label.length > 0);
    assert.ok(widget.description.length > 0);
  }
  assert.equal(HOME_WIDGET_SIZE_CLASS_NAMES.small, "");
  assert.equal(HOME_WIDGET_SIZE_CLASS_NAMES.wide, "col-span-2");
  for (const size of HOME_WIDGET_SIZES) {
    assert.ok(HOME_WIDGET_SIZE_LABELS[size].length > 0);
  }
});

test("Alo 1.269: Das Dashboard hat die Widget-Sektion ersetzt — Apps bleiben öffnen", () => {
  const home = readRepoFile("src/routes/_authenticated/index.tsx");
  // Owner-Entscheidung („Ersetze den Home-Bildschirm mit dem Dashboard"): Home
  // zeigt das anpassbare Dashboard statt der alten statischen Widget-Sektion.
  assert.match(home, /<HomeDashboard\b[^>]*userId=\{user\.id\}/);
  assert.doesNotMatch(home, /data-home-widget-id/);
  assert.doesNotMatch(home, /renderHomeWidget/);
  assert.doesNotMatch(home, /widgetViewModels/);
  assert.doesNotMatch(home, /settings\.widgetOrder/);
  assert.doesNotMatch(home, /aria-label="Widgets"/); // nur "Widgets anpassen" bleibt
  // Ehrlicher Hinweis im Anpassen-Panel: Dashboard-Editor statt alter Verwaltung
  assert.match(home, /aria-label="Widgets anpassen"/);
  assert.match(home, /Die Widgets der Startseite sind jetzt das Dashboard/);
  assert.match(home, /Dashboard-Editor/);
  // Apps bleiben über den filterbaren App-Bereiche-Dialog erreichbar, statt
  // als statische App-Gruppe auf der Dashboard-Startseite zu erscheinen.
  assert.match(home, /filterHomeAppLauncher\(searchableTiles/);
  assert.match(home, /launcherGroups\.map\(\(group\)/);
  assert.match(home, /aria-label="Apps durchsuchen"/);
  assert.doesNotMatch(home, /renderHomeGroup\("launcher", "Apps"/);
  assert.match(home, /const \{ orderedTiles, visibleAppIds \} = useMemo\(\(\) => \{/);
  // Die reinen Widget-Libs bleiben als getestete Quelle erhalten (ehrliche
  // Zustände leben dort weiterhin; gerendert werden sie vom Dashboard abgelöst).
  const widgetLib = readRepoFile("src/lib/home-widget-view-models.ts");
  assert.match(widgetLib, /Keine Messwerte für heute\./);
  assert.match(widgetLib, /Keine Trainingsdaten diese Woche\./);
  assert.match(widgetLib, /Unbekannter Stand\./);
  assert.match(widgetLib, /Alles gelesen\./);
  assert.match(widgetLib, /Kein KI-Anbieter aktiv\./);
  assert.match(widgetLib, /Noch keine Marketplace-Apps installiert\./);

  const catalog = readRepoFile("src/lib/home-widget-registry.ts");
  assert.match(catalog, /HOME_WIDGET_CATALOG = Object\.freeze/);
  const lib = readRepoFile("src/lib/home-app-hub.ts");
  assert.match(lib, /HOME_WIDGET_CATALOG/);
  assert.match(lib, /from "\.\/home-widget-registry"/);
  assert.match(lib, /schemaVersion: 4/);
});
