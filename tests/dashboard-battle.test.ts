import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Die Battle-Statistik nutzt nur echte, user-scoped Battle-Datenquellen", () => {
  const card = read("src/components/DashboardBattleCard.tsx");
  // Bilanz + Rating aus dem eigenen Profil (wie auf der Battle-Übersicht)
  assert.match(card, /\.from\("profiles"\)/);
  assert.match(card, /battle_wins, battle_losses, battle_rating/);
  assert.match(card, /\.eq\("id", userId\)/);
  // Begegnungen aus den echten Battles (nur eigene, aktiv oder beendet)
  assert.match(card, /\.from\("battles"\)/);
  assert.match(card, /host_id\.eq\.\$\{userId\},guest_id\.eq\.\$\{userId\}/);
  assert.match(card, /\.in\("status", \["active", "finished"\]\)/);
  // Eigene Reps aus battle_reps, user-scoped
  assert.match(card, /\.from\("battle_reps"\)/);
  assert.match(card, /\.eq\("user_id", userId\)/);
  // Gegnernamen ehrlich aus öffentlichen Profilen — wie in der Battle-Liga
  assert.match(card, /\.from\("public_profiles" as never\)/);
  assert.match(card, /display_name/);
  // Keine erfundenen Ergebnisse: Auswertung nur über die echte winner_id
  assert.match(card, /b\.winner_id === null\s*\?\s*"Unentschieden"/);
  assert.match(card, /b\.winner_id === userId\s*\?\s*"Sieg"\s*:\s*"Niederlage"/);
  // Bot-Battles werden als solche benannt, nicht als menschlicher Gegner
  assert.match(card, /b\.is_bot\s*\?\s*"Bot-Gegner"/);
});

test("Battle-Ergebnisse nutzen semantische Theme-Farben, Texte bleiben erkennbar", () => {
  const card = read("src/components/DashboardBattleCard.tsx");
  assert.match(
    card,
    /const resultClass =\s*b\.winner_id === userId\s*\?\s*"ml-2 font-semibold tabular-nums text-primary"\s*:\s*b\.winner_id === null\s*\?\s*"ml-2 tabular-nums text-muted-foreground"\s*:\s*"ml-2 font-semibold tabular-nums text-destructive"/,
  );
  assert.match(card, /className=\{resultClass\}/);
  assert.match(card, /\{result\}/);
});

test("Ehrliche Zustände: Laden, Ausfall, keine Battles — plus ehrliche Zähl-Grenzen", () => {
  const card = read("src/components/DashboardBattleCard.tsx");
  assert.match(card, /Lade Battle-Daten…/);
  assert.match(card, /Battles derzeit nicht erreichbar/);
  assert.match(card, /Noch keine Battles — starte ein Duell über die Battle-Übersicht/);
  assert.match(card, /role="status"/);
  // Summe nur aus den tatsächlich geladenen Rep-Meldungen, Grenze benannt
  assert.match(card, /REPS_LIMIT = 200/);
  assert.match(card, /Summe der letzten bis zu \{REPS_LIMIT\} Rep-Meldungen/);
  assert.match(card, /repsTruncated/);
  // Unbekannter Gegner bleibt unbekannt — kein Name erfunden
  assert.match(card, /display_name \?\? "Unbekannt"/);
  assert.match(card, /\?\? "Unbekannt"\)/);
});

test("Verdrahtung: WidgetId battleStats im Katalog, Union und TrainingDashboard", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  const dashboard = read("src/components/TrainingDashboard.tsx");
  assert.match(layout, /"battleStats"/);
  assert.match(
    layout,
    /id: "battleStats",\s*\n\s*label: "Battles",\s*\n\s*description: "Echte Duell-Bilanz, aktive Battles und eigene Reps",/,
  );
  assert.match(
    dashboard,
    /import \{ DashboardBattleCard \} from "@\/components\/DashboardBattleCard";/,
  );
  assert.match(
    dashboard,
    /case "battleStats":\s*\n\s*return userId \? wrap\(<DashboardBattleCard userId=\{userId\} \/>, size\) : null;/,
  );
  // Klickwege zu den echten Battle-Bereichen
  const card = read("src/components/DashboardBattleCard.tsx");
  assert.match(card, /to="\/battle"/);
  assert.match(card, /to="\/battle-league"/);
});

test("Bewusste Grenzen: Battle-Statistik auf Home (seit 1.270) und im Katalog, aber nicht im Dashboard-Standard", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  const layoutTest = read("tests/dashboard-layout.test.ts");
  const home = read("src/components/home/HomeDashboard.tsx");
  // battleStats gehört zum anpassbaren Dashboard-Katalog …
  assert.match(layoutTest, /"battleStats",/);
  // … und ist seit Alo 1.270 Teil der Home-Auswahl: Die Startseite IST das
  // Dashboard (Owner-Entscheidung 1.270), also zeigt sie die Battle-Statistik
  // als eines der 8 Home-Widgets. DEFAULT_LAYOUT bleibt ohne battleStats.
  assert.match(home, /battleStats/);
  // DEFAULT_LAYOUT (seit 1.270: 9 Einträge) bleibt ohne battleStats —
  // die Battle-Statistik ist Home-Widget, aber kein Standard-Dashboard-Eintrag.
  const defaults = layout.match(/export const DEFAULT_LAYOUT: LayoutItem\[\] = \[([\s\S]*?)\];/);
  assert.ok(defaults, "DEFAULT_LAYOUT vorhanden");
  assert.doesNotMatch(defaults![1], /battleStats/);
});
