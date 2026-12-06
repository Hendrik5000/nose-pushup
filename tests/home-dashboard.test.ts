import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  dashboardWidgetPositionAnnouncement,
  focusFirstDashboardWidgetChoice,
} from "../src/lib/dashboard-accessibility";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const buttonFor = (source: string, pattern: RegExp, label: string) => {
  const button = (source.match(/<button\b[\s\S]*?<\/button>/g) ?? []).find((markup) =>
    pattern.test(markup),
  );
  assert.ok(button, `${label} muss als eigene Schaltfläche vorhanden sein.`);
  return button;
};

const classesForButton = (button: string, label: string) => {
  const classes = button.match(/className="([^"]+)"/)?.[1];
  assert.ok(classes, `${label} muss einen prüfbaren Klassenwert haben.`);
  return classes;
};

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
  assert.match(
    homeDashboard,
    /rounded-2xl border border-border\/60 bg-gradient-to-br from-card\/75 via-card\/55 to-primary\/5 p-4 shadow-sm backdrop-blur-xl transition-\[border-color,box-shadow\] hover:border-primary\/20 hover:shadow-md sm:max-w-3xl sm:p-5/,
  );
  assert.match(homeDashboard, /focus-visible:ring-2 focus-visible:ring-ring/);
  // Nur ab sm wird die Hero-Beschreibung begrenzt; schmale Ansichten behalten die volle Breite.
  assert.match(homeDashboard, /mt-1 text-sm text-muted-foreground sm:max-w-2xl sm:leading-relaxed/);
});

test("Tageskennzahlen visualisieren den echten Fortschritt farb- und screenreaderfreundlich", () => {
  const card = read("src/components/DashboardDayStatsCard.tsx");
  assert.match(card, /Math\.max\(0, Math\.min\(100/);
  assert.match(card, /goalProgress !== null && goal !== null && reps !== null/);
  assert.match(card, /role="progressbar"/);
  assert.match(card, /aria-valuemin=\{0\}/);
  assert.match(card, /aria-valuemax=\{100\}/);
  assert.match(
    card,
    /aria-valuetext=\{`\$\{reps\} von \$\{goal\} Wiederholungen, \$\{goalProgress\}%`\}/,
  );
  assert.match(
    card,
    /className="h-full rounded-full bg-primary transition-\[width\] duration-500"/,
  );
  assert.match(card, /style=\{\{ width: `\$\{goalProgress\}%` \}\}/);
  assert.match(
    card,
    /border border-primary\/20 bg-gradient-to-br from-card via-card\/90 to-primary\/10/,
  );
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
  assert.match(grid, /resolveDashboardWidgets\(layout, supportedIds, renderWidget\)/);
  assert.match(grid, /moveDashboardWidget\(layout, id, dir, supportedIds\)/);
  assert.match(grid, /resolvedLayout\.widgets\.map/);
  // Default bleibt unverändert: volle Liste + Cockpit-Beschriftung
  assert.match(grid, /sectionNumber = "04"/);
  assert.match(grid, /customizeTitle = "Dein Cockpit"/);
  // Home übergibt seine eigene Beschriftung
  assert.match(grid, /sectionNumber\?: string/);
});

test("Home priorisiert Tages- und Wochenkennzahlen, ohne Trainings-Defaults zu verändern", () => {
  const homeDashboard = read("src/components/home/HomeDashboard.tsx");
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  const layout = read("src/lib/dashboard-layout.ts");
  const homeDefaultStart = homeDashboard.indexOf("export const HOME_DASHBOARD_DEFAULT_LAYOUT");
  const homeDefaultEnd = homeDashboard.indexOf("];", homeDefaultStart);

  assert.ok(homeDefaultStart >= 0 && homeDefaultEnd > homeDefaultStart);
  const homeDefault = homeDashboard.slice(homeDefaultStart, homeDefaultEnd);
  const dayStatsPosition = homeDefault.indexOf('id: "dayStats", size: "md"');
  const weeklyVolumePosition = homeDefault.indexOf('id: "weeklyVolume", size: "lg"');
  const newsPosition = homeDefault.indexOf('id: "news", size: "md"');
  assert.ok(
    dayStatsPosition >= 0 &&
      dayStatsPosition < weeklyVolumePosition &&
      weeklyVolumePosition < newsPosition,
    "Das Home-Standardlayout soll echte Kennzahlen vor sekundären Apps zeigen.",
  );
  assert.match(homeDashboard, /defaultLayout=\{HOME_DASHBOARD_DEFAULT_LAYOUT\}/);
  assert.match(grid, /defaultLayout\?: readonly LayoutItem\[\]/);
  assert.match(grid, /loadLayoutResult\(layoutScopeId, defaultLayout\)/);
  assert.match(grid, /resetLayout\(defaultLayout\)/);
  assert.match(layout, /defaultLayout: readonly LayoutItem\[\] = DEFAULT_LAYOUT/);
});

test("Home-Dashboard zeigt einen Leerezustand, wenn kein gespeichertes Widget Inhalt rendert", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  assert.match(
    grid,
    /const resolvedLayout = resolveDashboardWidgets\(layout, supportedIds, renderWidget\)/,
  );
  assert.match(grid, /const hasRenderableWidgets = resolvedLayout\.hasRenderableWidgets/);
  assert.match(grid, /\{!hasRenderableWidgets && \(/);
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /rendered\.hasRenderableContent/);
  const homeRenderer = read("src/components/home/HomeDashboard.tsx");
  assert.match(homeRenderer, /hasRenderableContent: true/);
  assert.match(homeRenderer, /hasRenderableContent: false/);
  const emptyState = grid.match(/\{!hasRenderableWidgets && \(([\s\S]*?)\n {6}\)\}/)?.[1];
  assert.ok(emptyState, "Der Leerezustand muss im Dashboard erscheinen.");
  assert.match(emptyState, /Deine Dashboard-Übersicht ist leer/);
  assert.match(emptyState, /Widgets auswählen/);
  assert.match(emptyState, /setEditing\(true\)[\s\S]*setAddOpen\(true\)/);
  assert.match(emptyState, /Standard wiederherstellen/);
  assert.match(emptyState, /onClick=\{restoreDefaultLayout\}/);
  assert.match(grid, /const isWidgetPickerOpen = editing && addOpen/);
  assert.match(grid, /aria-expanded=\{isWidgetPickerOpen\}/);
  assert.match(grid, /aria-controls=\{widgetPickerId\}/);
  assert.match(grid, /id=\{widgetPickerId\}[\s\S]*?role="region"/);
  assert.match(grid, /aria-label="Widgets zum Dashboard hinzufügen"/);
  assert.match(grid, /id=\{widgetPickerId\}\s+hidden=\{!isWidgetPickerOpen\}/);
  assert.match(grid, /ref=\{index === 0 \? firstWidgetChoiceRef : undefined\}/);
  assert.match(
    grid,
    /focusFirstDashboardWidgetChoice\([\s\S]*?isWidgetPickerOpen && missing\.length > 0/,
  );
  assert.match(grid, /focusAddWidgetAfterSelectionRef\.current = true/);
  assert.match(grid, /addWidgetButtonRef\.current\?\.focus\(\)/);
  assert.match(grid, /const restoreDefaultLayout = \(\) => \{/);
  assert.match(grid, /persistLayoutIfReadable\(next, false, layoutScopeId\)/);
  assert.match(grid, /setStorageReadFailed\(false\)/);
  assert.match(emptyState, /bg-gradient-to-br from-card\/90 via-card\/70 to-background\/85/);
  assert.match(emptyState, /role="status"/);
  assert.match(emptyState, /aria-live="polite"/);
  assert.match(emptyState, /ref=\{emptyStateActionRef\}/);
  assert.match(grid, /focusEmptyStateAfterRemovalRef\.current = true/);
  assert.match(grid, /emptyStateActionRef\.current\?\.focus\(\)/);
});

test("Der Widget-Picker fokussiert seine erste Option nur beim Öffnen mit einer Auswahl", () => {
  let focusCount = 0;
  const firstChoice = { focus: () => (focusCount += 1) };

  focusFirstDashboardWidgetChoice(false, firstChoice);
  assert.equal(focusCount, 0, "ein geschlossener Picker verschiebt den Fokus nicht");
  focusFirstDashboardWidgetChoice(true, null);
  assert.equal(focusCount, 0, "ein Picker ohne Optionen fokussiert kein nicht existentes Element");
  focusFirstDashboardWidgetChoice(true, firstChoice);
  assert.equal(focusCount, 1, "die erste auswählbare Widget-Option erhält den Fokus");
});

test("Layout-Lesefehler werden gemeldet und spätere Änderungen überschreiben keine gespeicherte Ansicht", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  assert.match(grid, /const LAYOUT_READ_WARNING =/);
  assert.match(grid, /const result = loadLayoutResult\(layoutScopeId, defaultLayout\)/);
  assert.match(grid, /setStorageReadFailed\(result\.storageReadFailed\)/);
  const persist = grid.match(
    /const persist = \(next: LayoutItem\[\]\) => \{([\s\S]*?)\n {2}\};/,
  )?.[1];
  assert.ok(persist, "Der geprüfte Speicherpfad muss vorhanden sein.");
  assert.match(persist, /persistLayoutIfReadable\(next, storageReadFailed, layoutScopeId\)/);
  assert.match(persist, /result === "read-failed" \? LAYOUT_READ_WARNING : LAYOUT_STORAGE_WARNING/);
  const commit = grid.match(
    /const commit = \(next: LayoutItem\[\]\) => \{([\s\S]*?)\n {2}\};/,
  )?.[1];
  assert.ok(commit, "Der Layout-Commit muss vorhanden sein.");
  assert.match(commit, /setLayout\(next\)/);
  assert.match(commit, /persist\(next\)/);
  assert.match(grid, /if \(dragId\) persist\(layout\)/);
  assert.match(grid, /Gespeichertes bleibt unverändert/);
});

test("Der bestehende Dashboard-Anpassungsschalter erfüllt das 44px-Touchziel", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  const toggle = buttonFor(grid, /aria-pressed=\{editing\}/, "Dashboard-Anpassungsschalter");
  assert.match(toggle, /inline-flex min-h-11 items-center justify-center/);
});

test("Die bestehenden Dashboard-Bearbeitungsaktionen erfüllen das 44px-Touchziel", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  const addWidget = buttonFor(
    grid,
    /onClick=\{\(\) => setAddOpen\(\(v\) => !v\)\}/,
    "Widget hinzufügen",
  );
  assert.match(
    classesForButton(addWidget, "Widget hinzufügen"),
    /inline-flex min-h-11 items-center justify-center/,
  );

  const reset = buttonFor(grid, /onClick=\{restoreDefaultLayout\}/, "Standard wiederherstellen");
  assert.match(
    classesForButton(reset, "Standard wiederherstellen"),
    /inline-flex min-h-11 items-center justify-center/,
  );

  const addChoice = buttonFor(grid, /onClick=\{\(\) => add\(w\.id\)\}/, "Widget-Auswahl");
  const addChoiceClasses = classesForButton(addChoice, "Widget-Auswahl");
  assert.match(addChoiceClasses, /min-h-11/);
  assert.match(addChoiceClasses, /hover:bg-accent/);
  assert.match(addChoiceClasses, /focus-visible:outline-none/);
  assert.match(addChoiceClasses, /focus-visible:ring-2 focus-visible:ring-ring/);
  assert.match(addChoiceClasses, /focus-visible:ring-offset-2/);
});

test("Alle vorhandenen Dashboard-Bearbeitungsschaltflächen zeigen Hover und Tastaturfokus", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  const toggle = buttonFor(grid, /aria-pressed=\{editing\}/, "Dashboard-Anpassungsschalter");
  assert.match(toggle, /hover:bg-primary\/90/);
  assert.match(toggle, /hover:border-primary\/40 hover:bg-secondary/);
  assert.match(toggle, /focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2/);
  const controls = [
    ["Widget hinzufügen", /onClick=\{\(\) => setAddOpen\(\(v\) => !v\)\}/],
    ["Standard wiederherstellen", /onClick=\{restoreDefaultLayout\}/],
    ["Widget-Auswahl", /onClick=\{\(\) => add\(w\.id\)\}/],
    ["Nach oben sortieren", /onClick=\{\(\) => move\(item\.id, -1\)\}/],
    ["Nach unten sortieren", /onClick=\{\(\) => move\(item\.id, 1\)\}/],
    ["Widget-Größe ändern", /onClick=\{\(\) => resize\(item\.id\)\}/],
    ["Widget entfernen", /onClick=\{\(\) => remove\(item\.id\)\}/],
  ] as const;
  const squareTouchTargets = new Set([
    "Nach oben sortieren",
    "Nach unten sortieren",
    "Widget-Größe ändern",
    "Widget entfernen",
  ]);

  for (const [label, pattern] of controls) {
    const button = buttonFor(grid, pattern, label);
    const classes = classesForButton(button, label);
    assert.match(classes, /min-h-11/);
    if (squareTouchTargets.has(label)) {
      assert.match(classes, /min-w-11/);
    }
    assert.match(classes, /transition(?:-colors)?/);
    assert.match(classes, /hover:/);
    assert.match(classes, /focus-visible:outline-none/);
    assert.match(classes, /focus-visible:ring-2/);
    assert.match(classes, /focus-visible:ring-(?:ring|destructive)/);
    assert.match(classes, /focus-visible:ring-offset-2/);
  }

  assert.match(
    classesForButton(buttonFor(grid, controls[6][1], "Widget entfernen"), "Widget entfernen"),
    /hover:bg-destructive\/10/,
  );
});

test("Dashboard-Bearbeitungsaktionen nennen das jeweilige Widget für Screenreader", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  assert.match(grid, /const widgetLabel = widgetMeta\(item\.id\)\.label/);
  assert.match(grid, /aria-label=\{`\$\{widgetLabel\} nach oben`\}/);
  assert.match(grid, /aria-label=\{`\$\{widgetLabel\} nach unten`\}/);
  assert.match(grid, /aria-label=\{`\$\{widgetLabel\}: Größe ändern/);
  assert.match(grid, /aria-label=\{`\$\{widgetLabel\} entfernen`\}/);
});

test("Tastatur-Sortierung meldet die neue Widgetposition an Screenreader", () => {
  assert.equal(dashboardWidgetPositionAnnouncement("Nexus", 2, 4), "Nexus, Position 2 von 4.");
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  assert.match(
    grid,
    /dashboardWidgetPositionAnnouncement\(widgetMeta\(id\)\.label, position, visibleItems\.length\)/,
  );
  assert.match(
    grid,
    /<p className="sr-only" role="status" aria-live="polite" aria-atomic="true">[\s\S]*?\{sortAnnouncement\}/,
  );
});

test("Das Dashboard meldet nicht verfügbare lokale Speicherung, ohne Sitzungsänderungen zu verwerfen", () => {
  const grid = read("src/components/dashboard/DashboardGrid.tsx");
  assert.match(
    grid,
    /Änderungen gelten nur für diese Sitzung; lokales Speichern ist nicht verfügbar/,
  );
  assert.match(grid, /persistLayoutIfReadable\(next, storageReadFailed, layoutScopeId\)/);
  assert.match(grid, /result === "saved"/);
  assert.match(grid, /LAYOUT_STORAGE_WARNING/);
  assert.match(grid, /role="status"[\s\S]*?aria-live="polite"[\s\S]*?\{storageStatus\}/);
});

test("Alo 1.270: Die Startseite IST das Dashboard; Apps öffnen über das App-Bereiche-Menü", () => {
  const index = read("src/routes/_authenticated/index.tsx");
  assert.match(index, /import \{ HomeDashboard \} from "@\/components\/home\/HomeDashboard"/);
  // Owner-Entscheidung: Der Home-Bildschirm wird komplett vom Dashboard
  // ersetzt — die App-Kacheln leben im „App-Bereiche“-Dialog (anderes Menü).
  // Nutzerwechsel remountet lokale Widget-Zustände, statt sie kurz zu teilen.
  assert.match(index, /<HomeDashboard\s+key=\{user\.id\}\s+userId=\{user\.id\}/);
  // Alo 1.270: Apps leben im durchsuch- und filterbaren App-Bereiche-Dialog,
  // nicht in einer statischen App-Gruppe auf der Dashboard-Startseite.
  assert.match(index, /filterHomeAppLauncher\(searchableTiles/);
  assert.match(index, /launcherGroups\.map\(\(group\)/);
  assert.doesNotMatch(index, /renderHomeGroup\("launcher", "Apps"/);
  assert.match(index, /Suche Apps, filtere nach Bereich/);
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
