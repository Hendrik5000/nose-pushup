import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf-8");

test("Alo 1.270: Kennzahlen-Widget nutzt echte Datenquelle und ehrliche Platzhalter", () => {
  const card = read("src/components/DashboardDayStatsCard.tsx");
  // Echte Quelle: geteilter Hook mit dem Home-Datenzugriff
  assert.match(card, /useHomeDayData\(userId\)/);
  // Ehrlichkeit: fehlende Werte werden als „—" gezeigt, nicht erfunden
  assert.match(card, /"—"/);
  // Verdrahtung: Katalog + TrainingDashboard + HomeDashboard
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /\{ id: "dayStats", size: "md" \}/);
  const training = read("src/components/TrainingDashboard.tsx");
  assert.match(training, /case "dayStats":/);
  const home = read("src/components/home/HomeDashboard.tsx");
  assert.match(home, /case "dayStats":/);
  assert.match(home, /DashboardDayStatsCard/);
});

test("Alo 1.270: Vorschläge sind regelbasiert aus echten Kennzahlen, max 3, keine Erfundenen", () => {
  const card = read("src/components/DashboardSuggestionsCard.tsx");
  // Alle 4 dokumentierten Regeln existieren
  assert.match(card, /goal-open/);
  assert.match(card, /goal-missing/);
  assert.match(card, /week-empty/);
  assert.match(card, /streak-risk/);
  // Ehrliche Begrenzung
  assert.match(card, /slice\(0, 3\)/);
  // Kennzeichnung: abgeleitet, nicht erfunden
  assert.match(card, /Abgeleitet aus deinen echten Kennzahlen/);
  assert.match(card, /keine\s+erfundenen/);
  // Verdrahtung
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /\{ id: "suggestions", size: "md" \}/);
  const training = read("src/components/TrainingDashboard.tsx");
  assert.match(training, /case "suggestions":/);
  const home = read("src/components/home/HomeDashboard.tsx");
  assert.match(home, /case "suggestions":/);
  assert.match(home, /DashboardSuggestionsCard/);
});

test("Alo 1.270: Vorschlags-Icon nutzt einen dekorativen Theme-Akzent", () => {
  const card = read("src/components/DashboardSuggestionsCard.tsx");
  assert.match(card, /className="inline-flex size-7[^"]*bg-primary\/10 text-primary"/);
  assert.match(card, /<Lightbulb aria-hidden="true" className="size-4" \/>/);
  assert.doesNotMatch(card, /#[\da-f]{3,8}\b/i);
});

test("Alo 1.270: Home-Hero nutzt echte Alo-Bild-Assets und ein deterministisches Tagesbild", () => {
  const home = read("src/components/home/HomeDashboard.tsx");
  // Nur echte Assets aus public/ — keine Fremdquelle
  for (const asset of ["aurora", "dawn", "forest", "ocean"]) {
    assert.match(home, new RegExp(`/home-backgrounds/${asset}\\.svg`));
    assert.ok(
      readFileSync(`public/home-backgrounds/${asset}.svg`, "utf-8").length > 0,
      `${asset}.svg existiert`,
    );
  }
  // Deterministische Auswahl (dayOfYear % Länge) — kein Zufall pro Render
  assert.match(home, /dayOfYear % HERO_IMAGES\.length/);
});

test("Alo 1.270: HomeDashboard zeigt alle 8 Widgets inklusive Stundenplan und Vorschlägen", () => {
  const home = read("src/components/home/HomeDashboard.tsx");
  for (const id of [
    "dayStats",
    "news",
    "games",
    "nexus",
    "weeklyVolume",
    "battleStats",
    "timetable",
    "suggestions",
    "tasks",
    "week",
  ]) {
    assert.match(home, new RegExp(`"${id}"`));
  }
  assert.match(home, /HOME_DASHBOARD_WIDGET_IDS/);
});

test("Alo 1.270: App-Bereiche-Dialog ist der ehrliche App-Einstieg auf der Startseite", () => {
  const index = read("src/routes/_authenticated/index.tsx");
  assert.match(index, /open=\{homeMenuOpen\}/);
  assert.match(index, /App-Bereiche/);
  assert.match(index, /filterHomeAppLauncher\(searchableTiles/);
  assert.match(index, /launcherGroups\.map\(\(group\)/);
  assert.doesNotMatch(index, /renderHomeGroup\("launcher", "Apps"/);
  // Die Launcher-Page rendert ausschließlich das Dashboard
  assert.match(index, /<HomeDashboard\b[^>]*userId=\{user\.id\}/);
});
