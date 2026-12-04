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

test("Die Startseite führt mit dem Dashboard; der App-Hub bleibt darunter erhalten", () => {
  const index = read("src/routes/_authenticated/index.tsx");
  assert.match(index, /import \{ HomeDashboard \} from "@\/components\/home\/HomeDashboard"/);
  // Dashboard oberhalb der App-Kacheln auf der ersten Startseite
  const dashboardPos = index.indexOf("<HomeDashboard userId={user.id} />");
  const hubPos = index.indexOf('{renderHomeGroup("launcher", "Apps", currentHomePageTiles)}');
  assert.ok(dashboardPos > -1, "HomeDashboard fehlt auf der Startseite");
  assert.ok(hubPos > dashboardPos, "App-Hub muss unter dem Dashboard liegen");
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
  for (const id of ["trainingProgress", "briefing", "news", "games", "nexus", "weeklyVolume"]) {
    assert.match(layout, new RegExp(`\\{ id: "${id}", size: "`));
  }
  // Test-Pin und Code bleiben synchron
  for (const id of ["news", "games", "nexus", "weeklyVolume"]) {
    assert.match(layoutTest, new RegExp(`\\{ id: "${id}", size: "`));
  }
  assert.match(layout, /Das Dashboard ist die Start-Übersicht/);
});
