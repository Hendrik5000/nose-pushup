import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Das Home-Dashboard rendert genau die vier eigenständigen Zentrale-Widgets", () => {
  const homeDashboard = read("src/components/home/HomeDashboard.tsx");
  assert.match(homeDashboard, /export const HOME_DASHBOARD_WIDGET_IDS = \[/);
  for (const id of ["news", "games", "nexus", "weeklyVolume"]) {
    assert.match(homeDashboard, new RegExp(`"${id}"`));
  }
  // Jedes Widget bekommt echte Daten (userId), keine Platzhalter
  assert.match(homeDashboard, /<DashboardNewsCard userId=\{userId\} \/>/);
  assert.match(homeDashboard, /<DashboardNexusCard userId=\{userId\} \/>/);
  assert.match(homeDashboard, /<WeeklyVolumeCard userId=\{userId\} \/>/);
  assert.match(homeDashboard, /<DashboardGamesCard \/>/);
  // Trainings-exklusive Widgets laufen hier bewusst nicht
  assert.doesNotMatch(homeDashboard, /TrainingDashboard|GymPartnerPanel|DailyBriefingCard/);
});

test("Der Home-Hero nutzt eine responsive Glass-Oberfläche mit Theme- und CTA-Zuständen", () => {
  const homeDashboard = read("src/components/home/HomeDashboard.tsx");
  // Theme-Tokens statt fester Farben halten Light- und Dark-Mode im Gleichlauf.
  assert.match(homeDashboard, /border border-border\/60 bg-cover bg-center p-5 .* sm:p-7/);
  assert.match(
    homeDashboard,
    /bg-gradient-to-br from-background\/95 via-background\/85 to-background\/75 backdrop-blur-md/,
  );
  assert.match(
    homeDashboard,
    /bg-card\/70 .*hover:border-primary\/40 hover:bg-card\/95 hover:shadow-md/,
  );
  assert.match(homeDashboard, /focus-visible:ring-2 focus-visible:ring-ring/);
  // Nur ab sm wird die Hero-Beschreibung begrenzt; schmale Ansichten behalten die volle Breite.
  assert.match(homeDashboard, /mt-1 text-sm text-muted-foreground sm:max-w-2xl sm:leading-relaxed/);
});

test("DashboardGrid unterstützt begrenzte Widget-Listen ohne Platzhalter-Slots", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  assert.match(grid, /supportedIds\?: readonly WidgetId\[\]/);
  assert.match(
    grid,
    /const isSupported = \(id: WidgetId\) => !supportedIds \|\| supportedIds\.includes\(id\)/,
  );
  // Auswahlliste und Rendern respektieren die Grenze
  assert.match(grid, /isSupported\(w\.id\) && !layout\.some\(\(l\) => l\.id === w\.id\)/);
  assert.match(grid, /if \(!isSupported\(item\.id\)\) return null;/);
  // Default bleibt unverändert: volle Liste + Cockpit-Beschriftung
  assert.match(grid, /sectionNumber = "04"/);
  assert.match(grid, /customizeTitle = "Dein Cockpit"/);
  // Home übergibt seine eigene Beschriftung
  assert.match(grid, /sectionNumber\?: string/);
});

test("Der bestehende Dashboard-Anpassungsschalter erfüllt das 44px-Touchziel", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  const toggle = grid.match(/<button\s+type="button"\s+aria-pressed=\{editing\}[\s\S]*?<\/button>/);
  assert.ok(toggle, "Der Dashboard-Anpassungsschalter muss vorhanden sein.");
  assert.match(toggle[0], /inline-flex min-h-11 items-center justify-center/);
});

test("Die bestehenden Dashboard-Bearbeitungsaktionen erfüllen das 44px-Touchziel", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  const addWidget = grid.match(
    /onClick=\{\(\) => setAddOpen\(\(v\) => !v\)\}[\s\S]*?className="([^"]*)"/,
  );
  assert.ok(addWidget, "Die bestehende Widget-Hinzufügen-Schaltfläche muss vorhanden sein.");
  assert.match(addWidget[1], /inline-flex min-h-11 items-center justify-center/);

  const reset = grid.match(/setLayout\(resetLayout\(\)\);[\s\S]*?className="([^"]*)"/);
  assert.ok(reset, "Die bestehende Standard-Schaltfläche muss vorhanden sein.");
  assert.match(reset[1], /inline-flex min-h-11 items-center justify-center/);

  const addChoice = grid.match(/onClick=\{\(\) => add\(w\.id\)\}[\s\S]*?className="([^"]*)"/);
  assert.ok(addChoice, "Die vorhandene Widget-Auswahl muss anklickbar bleiben.");
  assert.match(addChoice[1], /min-h-11/);
  assert.match(addChoice[1], /hover:bg-accent/);
  assert.match(addChoice[1], /focus-visible:outline-none/);
  assert.match(addChoice[1], /focus-visible:ring-2 focus-visible:ring-ring/);
  assert.match(addChoice[1], /focus-visible:ring-offset-2/);
});

test("Alo 1.270: Die Startseite IST das Dashboard; Apps öffnen über das App-Bereiche-Menü", () => {
  const index = read("src/routes/_authenticated/index.tsx");
  assert.match(index, /import \{ HomeDashboard \} from "@\/components\/home\/HomeDashboard"/);
  // Owner-Entscheidung: Der Home-Bildschirm wird komplett vom Dashboard
  // ersetzt — die App-Kacheln leben im „App-Bereiche“-Dialog (anderes Menü).
  assert.match(index, /<HomeDashboard\s+userId=\{user\.id\}/);
  // Alo 1.270: Die komplette App-Liste lebt im Dialog — die Startseite selbst
  // rendert ausschließlich das Dashboard (Reihenfolge im JSX egal).
  assert.match(index, /\{renderHomeGroup\("launcher", "Apps", orderedTiles\)\}/);
  assert.match(index, /Alle Apps auf einen Blick/);
  // Die Startseite enthält die Kacheln nicht mehr (kein Pager, kein Swipe)
  assert.doesNotMatch(index, /alo-launcher-page-dot/);
  assert.doesNotMatch(index, /homeTouchStartXRef/);
  assert.doesNotMatch(index, /currentHomePageTiles/);
  // Das Menü ist der ehrliche App-Einstieg: Dialog + vollständige Liste
  assert.match(index, /App-Bereiche \u00f6ffnen|App-Bereiche öffnen/);
  assert.match(index, /open=\{homeMenuOpen\}/);
  const heading = read("src/components/home/HomeDashboard.tsx");
  assert.match(heading, /id="home-dashboard-heading"/);
  assert.match(heading, /Dein Dashboard/);
  // Gleiche Layout-Konfiguration wie die Trainings-Übersicht (eine Wahrheit)
  assert.match(heading, /DashboardGrid\s*\n?\s*renderWidget=\{renderWidget\}/);
  assert.match(heading, /supportedIds=\{HOME_DASHBOARD_WIDGET_IDS\}/);
});

test("Der Dashboard-Standard enthält jetzt die Zentrale-Widgets", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  const layoutTest = read("tests/dashboard-layout.test.ts");
  for (const id of [
    "trainingProgress",
    "briefing",
    "news",
    "games",
    "nexus",
    "weeklyVolume",
    "dayStats",
    "timetable",
    "suggestions",
    "tasks",
    "week",
  ]) {
    assert.match(layout, new RegExp(`\\{ id: "${id}", size: "`));
  }
  // Test-Pin und Code bleiben synchron
  for (const id of [
    "news",
    "games",
    "nexus",
    "weeklyVolume",
    "dayStats",
    "timetable",
    "suggestions",
    "tasks",
    "week",
  ]) {
    assert.match(layoutTest, new RegExp(`\\{ id: "${id}", size: "`));
  }
  assert.match(layout, /Das Dashboard ist die Start-Übersicht/);
});
