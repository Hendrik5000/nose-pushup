import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  HOME_WIDGET_CATALOG,
  type HomeWidgetCatalogEntry,
} from "../src/lib/home-widget-registry.ts";

test("widget registry entries are unique and fully described", () => {
  const ids = HOME_WIDGET_CATALOG.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length, "Widget-IDs müssen eindeutig sein.");
  for (const widget of HOME_WIDGET_CATALOG as readonly HomeWidgetCatalogEntry[]) {
    assert.ok(widget.label.length > 0, `Widget ${widget.id} braucht ein Label.`);
    assert.ok(widget.description.length > 0, `Widget ${widget.id} braucht eine Beschreibung.`);
    assert.ok(widget.sourceApp.length > 0, `Widget ${widget.id} braucht einen sourceApp-Bereich.`);
  }
});

test("every Alo area with home data contributes a widget", () => {
  const ids = HOME_WIDGET_CATALOG.map(({ id }) => id);
  for (const expected of [
    "health-today",
    "fitness-week",
    "daily-goal",
    "nexus-unread",
    "postfach-unread",
    "ai-status",
    "installed-apps",
  ]) {
    assert.ok(ids.includes(expected), `catalog must contain ${expected}`);
  }
  const sourceApps = new Set(HOME_WIDGET_CATALOG.map(({ sourceApp }) => sourceApp));
  for (const app of [
    "Alo Health",
    "Alo Training",
    "Nexus",
    "Postfach",
    "Mira-Einstellungen",
    "Marketplace",
  ]) {
    assert.ok(sourceApps.has(app), `sourceApp ${app} fehlt im Katalog.`);
  }
});

test("home hub derives schema validation and catalog from the widget registry", () => {
  const hub = readFileSync(new URL("../src/lib/home-app-hub.ts", import.meta.url), "utf8");
  assert.match(hub, /from "\.\/home-widget-registry"/);
  assert.doesNotMatch(hub, /id: "nexus-unread"/, "Katalog nicht doppelt pflegen.");

  const home = readFileSync(
    new URL("../src/routes/_authenticated/index.tsx", import.meta.url),
    "utf8",
  );
  // Alo 1.243: die Widget-Anzeige-Logik lebt pure in home-widget-view-models.ts;
  // index.tsx berechnet die Modelle per useMemo statt per inline Switch.
  const widgetLib = readFileSync(
    new URL("../src/lib/home-widget-view-models.ts", import.meta.url),
    "utf8",
  );
  assert.match(widgetLib, /case "daily-goal":/);
  assert.match(widgetLib, /case "postfach-unread":/);
  assert.match(widgetLib, /Kein Tagesziel gesetzt\./);
  assert.match(widgetLib, /Postfach nicht verfügbar\./);
  // Alo 1.269: index.tsx rendert die Widget-Modelle nicht mehr — das
  // anpassbare Dashboard ist die Widget-Fläche der Startseite; die Logik
  // bleibt pure in der Lib und wird dort direkt getestet.
  assert.doesNotMatch(home, /computeHomeWidgetViewModels/);
  assert.match(home, /usePostfach\(\)/);
});
