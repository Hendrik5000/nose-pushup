import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const CARDS = [
  "src/components/DashboardNewsCard.tsx",
  "src/components/DashboardGamesCard.tsx",
  "src/components/DashboardNexusCard.tsx",
  "src/components/WeeklyVolumeCard.tsx",
  "src/components/DashboardBattleCard.tsx",
];

test("Alle 5 Dashboard-Widgets teilen dieselbe Kartenfamilie (HIG-Glas-Raster)", () => {
  for (const path of CARDS) {
    const card = read(path);
    // Ein gemeinsamer Kartenmantel: gleicher Radius, gleiche Glas-Fläche, gleiches Raster
    assert.match(
      card,
      /rounded-3xl border border-border bg-card\/60 p-4/,
      `${path}: Kartenmantel weicht ab`,
    );
    // Widget-Kopf: Icon + Titel in einem Rhythmus, Metadaten tabular rechts
    assert.match(card, /inline-flex items-center gap-2 text-sm font-semibold/);
  }
  // Der Wochen-Volumen-Kopf hat jetzt auch ein Icon wie die anderen vier Karten
  assert.match(read(CARDS[3]), /<BarChart3 aria-hidden="true" className="size-4" \/>/);
});

test("Interaktive Elemente folgen den App-weiten HIG-Ritualen (Touch + Fokus)", () => {
  // Wochen-Volumen ist absichtlich ausgenommen: Die Karte ist rein lesend
  // (SVG-Chart mit role="img") und enthält kein klickbares Element —
  // ein Druck-Ritual dort wäre eine unehrliche Klick-Affordanz.
  const interactiveCards = CARDS.filter((path) => path !== "src/components/WeeklyVolumeCard.tsx");
  for (const path of interactiveCards) {
    const card = read(path);
    // Sanfte Druck-Rückmeldung auf jedem klickbaren Element (wie AiCoachCard & Co.)
    assert.match(card, /active:scale-\[0\.98\]/, `${path}: keine Touch-Rückmeldung`);
    // Sichtbarer Tastatur-Fokus mit dem existierenden Ring-Token
    assert.match(
      card,
      /focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/,
      `${path}: kein Fokus-Ritual`,
    );
    // Touch-Zielgröße bleibt bestehen
    assert.match(card, /min-h-11/);
  }
  // Das rein lesende Wochen-Volumen-Widget hat bewusst keine klickbaren Elemente
  const weekly = read("src/components/WeeklyVolumeCard.tsx");
  assert.doesNotMatch(weekly, /<Link|<button/);
});

test("Design-Politur ändert keine Inhalte: Datenquellen, Zustände und Klickwege bleiben", () => {
  const battle = read("src/components/DashboardBattleCard.tsx");
  const weekly = read("src/components/WeeklyVolumeCard.tsx");
  // Battle-Quellen unangetastet
  assert.match(battle, /\.from\("battles"\)/);
  assert.match(battle, /to="\/battle"/);
  assert.match(battle, /to="\/battle-league"/);
  // Wochen-Volumen-Quelle unangetastet (Pin aus weekly-volume.test.ts bleibt gültig)
  assert.match(weekly, /from\("workouts"\)/);
  assert.match(weekly, /\.eq\("exercise_id", "pushup"\)/);
  assert.match(weekly, /isRunningWeek\s*\?\s*"fill-primary"/);
  assert.match(weekly, /isBestCompletedWeek\s*\?\s*"fill-chart-accent"/);
  assert.match(weekly, /:\s*"fill-primary\/45"/);
  assert.match(
    read("src/styles.css"),
    /--color-chart-accent: color-mix\(in srgb, var\(--accent\) 50%, var\(--foreground\)\)/,
  );
});
