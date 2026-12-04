/**
 * Alo 1.243: Performance-Audit - reine Widget-ViewModels + useMemo im Home-Hub.
 * Die Widget-Anzeige-Logik läuft jetzt außerhalb der Komponente; index.tsx
 * berechnet die Modelle nur noch bei echten Datenänderungen neu.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  computeHomeWidgetViewModels,
  homeWidgetViewModel,
} from "../src/lib/home-widget-view-models";
import { HOME_WIDGET_CATALOG } from "../src/lib/home-widget-registry";

const emptyCtx = {
  healthToday: null,
  streak: 0,
  weeklyWorkouts: null,
  dailyReps: null,
  dailyGoal: 0,
  postfach: { available: false, unreadCount: 0 },
  nexusUnread: null,
  aiStatus: null,
  installs: [],
} as const;

const index = () => readFileSync("src/routes/_authenticated/index.tsx", "utf8");

describe("home-widget-view-models", () => {
  it("liefert für alle Katalog-Widgets ein Modell (pur, ohne Komponente)", () => {
    const models = computeHomeWidgetViewModels(emptyCtx);
    assert.equal(Object.keys(models).length, HOME_WIDGET_CATALOG.length);
    for (const entry of HOME_WIDGET_CATALOG) {
      assert.ok(models[entry.id].title.length > 0, `Titel für ${entry.id}`);
      assert.ok(models[entry.id].body.length > 0, `Body für ${entry.id}`);
    }
  });

  it("bleibt ohne Daten ehrlich (keine erfundenen Werte)", () => {
    const models = computeHomeWidgetViewModels(emptyCtx);
    assert.equal(models["health-today"].body, "Keine Messwerte für heute.");
    assert.equal(models["daily-goal"].body, "Kein Tagesziel gesetzt.");
    assert.equal(models["postfach-unread"].body, "Postfach nicht verfügbar.");
    assert.equal(models["nexus-unread"].body, "Unbekannter Stand.");
    assert.equal(models["ai-status"].body, "Kein KI-Anbieter aktiv.");
    assert.equal(models["installed-apps"].body, "Noch keine Marketplace-Apps installiert.");
    assert.equal(models["postfach-unread"].link, null);
    assert.equal(models["nexus-unread"].link, null);
  });

  it("Tagesziel und Postfach zeigen echte Stände mit korrekten Links", () => {
    const models = computeHomeWidgetViewModels({
      ...emptyCtx,
      dailyReps: 45,
      dailyGoal: 50,
      postfach: { available: true, unreadCount: 3 },
      nexusUnread: 12,
    });
    assert.equal(models["daily-goal"].body, "45 / 50 Wiederholungen heute");
    assert.equal(models["postfach-unread"].body, "3 ungelesene Nachrichten");
    assert.deepEqual(models["postfach-unread"].link, { to: "/postfach", label: "Postfach öffnen" });
    assert.equal(models["nexus-unread"].body, "12 ungelesene Nachrichten");
    assert.deepEqual(models["nexus-unread"].link, { to: "/chat", label: "Nexus öffnen" });
  });

  it("Tagesziel erreicht und Alles-gelesen-Zustände sind ehrlich", () => {
    const models = computeHomeWidgetViewModels({
      ...emptyCtx,
      dailyReps: 60,
      dailyGoal: 50,
      postfach: { available: true, unreadCount: 0 },
      nexusUnread: 0,
    });
    assert.equal(models["daily-goal"].body, "Ziel erreicht: 60 / 50 Wiederholungen");
    assert.equal(models["postfach-unread"].body, "Alles gelesen.");
    assert.equal(models["nexus-unread"].body, "Alles gelesen.");
  });

  it("installed-apps zeigt max. 4 Namen und den Rest als +N weitere", () => {
    const installs = Array.from({ length: 6 }, (_, i) => ({
      appId: `app-${i}-12345678`,
      version: 1,
      enabled: true,
      manifestName: `App ${i}`,
    }));
    const model = homeWidgetViewModel("installed-apps", { ...emptyCtx, installs });
    assert.equal(model.body, "App 0 · App 1 · App 2 · App 3 · +2 weitere");
    assert.deepEqual(model.link, { to: "/marketplace", label: "Marketplace öffnen" });
  });

  it("Alo 1.269: index.tsx rendert die Widget-Modelle nicht mehr — die Lib bleibt pure getestet", () => {
    const src = index();
    // Owner-Entscheidung: Das Dashboard ist die Widget-Fläche der Startseite;
    // die alte statische Widget-Pipeline ist aus der Route entfernt.
    assert.doesNotMatch(src, /computeHomeWidgetViewModels/);
    assert.doesNotMatch(src, /widgetViewModels/);
    assert.doesNotMatch(src, /renderHomeWidget/);
    // Die App-Kachel-Pipeline bleibt (Apps bleiben weiterhin öffnen).
    assert.match(src, /const \{ orderedTiles, visibleAppIds \} = useMemo\(\(\) => \{/);
    assert.match(src, /\[canSeeAdmin, installState, pluginState, settings\]/);
    // Die Logik lebt unverändert pure in der Lib — weiterhin direkt getestet.
    const widgetLib = readFileSync(
      new URL("../src/lib/home-widget-view-models.ts", import.meta.url),
      "utf8",
    );
    assert.match(widgetLib, /export function computeHomeWidgetViewModels/);
  });
});
