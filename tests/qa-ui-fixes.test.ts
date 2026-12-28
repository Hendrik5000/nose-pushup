import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { FOOTBALL_FETCH_TIMEOUT_MS, isClickableFootballMatch } from "../src/lib/football.ts";
import type { FootballMatch } from "../src/lib/football.ts";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

const footballRoute = read("routes/football.tsx");
const sportsRoute = read("routes/sports.tsx");
const authRoute = read("routes/auth.tsx");
const catalog = read("components/marketplace/MarketplaceAppCatalog.tsx");
const css = read("alo-sitewide-redesign.css");

const baseMatch: FootballMatch = {
  id: 12345,
  home: "FC Bayern",
  away: "Borussia Dortmund",
  kickOffUtc: null,
  finished: false,
  homeGoals: null,
  awayGoals: null,
  groupName: "",
  groupOrder: 0,
};

test("unvollständige Spiele erhalten bewusst keinen Detail-Link (kein /match/undefined)", () => {
  assert.equal(isClickableFootballMatch(baseMatch), true);
  assert.equal(isClickableFootballMatch({ ...baseMatch, id: undefined as never }), false);
  assert.equal(isClickableFootballMatch({ ...baseMatch, id: "" }), false);
  assert.equal(isClickableFootballMatch({ ...baseMatch, home: "" }), false);
  assert.equal(isClickableFootballMatch({ ...baseMatch, away: "  " }), false);
  assert.equal(isClickableFootballMatch(null), false);
  assert.equal(isClickableFootballMatch(undefined), false);
});

test("Alle Spielzeilen nutzen denselben Guard für Detail-Links", () => {
  const catalogue = read("lib/sports-catalog.ts");
  assert.match(catalogue, /isClickableFootballMatch\(match\)/);
  assert.match(catalogue, /\/match\/undefined/);
  for (const route of [footballRoute, sportsRoute]) {
    assert.match(route, /SportsMatchCard/);
    assert.doesNotMatch(route, /`\/match\//);
  }
});

test("Ladehang ist behoben: Jeder Abruf endet nach zwölf Sekunden, auch ohne Antwort", () => {
  assert.equal(FOOTBALL_FETCH_TIMEOUT_MS, 12_000);
  // Das Verhalten selbst prüft sports-store.test.ts; hier zählt, dass niemand daran vorbei lädt.
  const store = read("lib/sports-store.ts");
  assert.match(store, /Promise\.race/);
  assert.match(store, /\}, FOOTBALL_FETCH_TIMEOUT_MS\);/);
  assert.equal(store.match(/await fetch\(/g)?.length, 1);
  for (const route of [footballRoute, sportsRoute]) {
    assert.doesNotMatch(route, /\bfetch\(/);
    assert.match(route, /Erneut versuchen/);
  }
});

test("Öffentliche Apps respektieren die feste Unter-Navigation in jedem Layout", () => {
  assert.match(
    css,
    /html\[data-navigation-visible="true"\]\[data-navigation-layout="bottom"\] \.alo-public-app-shell/,
  );
  assert.match(css, /padding-bottom: var\(--homebar-bottom-space/);
});

test("Anmeldung behält Glas-Karten, Sports nutzt neutrale Karten mit Theme-Farben", () => {
  assert.match(css, /\.alo-glass-card \{[\s\S]*?var\(--alo-site-glass\)/);
  assert.match(css, /backdrop-filter: blur\(14px\) saturate\(1\.25\)/);
  const sportsStyles = read("components/sports/alo-sports.css");
  assert.match(sportsStyles, /\.alo-sports-card \{[^}]*background: var\(--sp-card\)/);
  assert.doesNotMatch(sportsStyles, /backdrop-filter|linear-gradient/);
  assert.doesNotMatch(sportsRoute, /alo-glass-card/);
  assert.match(authRoute, /alo-glass-card/);
  // Kennzahlenfläche: kein dunkelgrünes Einzelfarbe-Slab mehr, Theme-Tokens statt dessen.
  assert.doesNotMatch(sportsRoute, /linear-gradient\(135deg,#102c2b/);
  assert.doesNotMatch(sportsRoute, /bg-card\/70 p-5 shadow-sm backdrop-blur-sm sm:p-7/);
});

test("Spielzeilen: Teams und Spielstand in einer Zeile, Namen brechen um statt abzuschneiden", () => {
  const parts = read("components/sports/SportsParts.tsx");
  const styles = read("components/sports/alo-sports.css");
  const order = ["alo-sports-row-state", 'data-side="home"', "alo-sports-row-middle", "awayShort"];
  const positions = order.map((part) => parts.indexOf(part));
  assert.ok(positions.every((position, index) => position > (positions[index - 1] ?? 0)));
  const team = styles.match(/\.alo-sports-row-team > span \{[^}]*\}/)?.[0] ?? "";
  assert.ok(team, "Regel für Vereinsnamen fehlt");
  assert.doesNotMatch(team, /ellipsis|nowrap/);
  // Torschützen stehen beim Spiel, die Tabelle ist ein eigener Reiter.
  assert.match(read("routes/match.$matchId.tsx"), /<Events match=\{match\} \/>/);
  assert.match(footballRoute, /<TabsTrigger value="tabelle">Tabelle<\/TabsTrigger>/);
});

test("Marketplace: categories fit without swiping and discovery is split into games and tools", () => {
  const compact = read("components/marketplace/marketplace-compact.css");
  assert.match(catalog, /alo-marketplace-card/); // Similar apps inside the details dialog.
  assert.match(catalog, /alo-marketplace-categories grid grid-cols-2/);
  assert.match(catalog, /title: "Spiele"/);
  assert.match(catalog, /title: "Werkzeuge"/);
  assert.doesNotMatch(catalog, /Kategorien: seitlich wischen/);
  assert.match(compact, /nav\.alo-marketplace-categories \{[\s\S]*?mask-image: none/);
});

test("Anmeldung bleibt kompakt: kurzer Gast-Hinweis, klarer Konto-sichern-Hinweis", () => {
  // Der lange Fließtext ist in beiden Design-Varianten ersetzt.
  assert.doesNotMatch(authRoute, /Dein Training wird im Gastkonto auf dem Server gespeichert/);
  assert.match(authRoute, /Training ohne E-Mail starten — später im Profil/);
  assert.match(authRoute, /Profil → Konto sichern/);
  // Desktop: Karte nicht mehr schmal-schwebend, Familien-Glas.
  assert.match(authRoute, /w-full max-w-md/);
  // Hinweise sind einklappbar statt Dauer-Fließtext.
  assert.match(authRoute, /Wichtige Hinweise zum Gastkonto/);
});

test("Ladezeilen nennen die tatsächlich geladene Liga (keine Bundesliga-Pauschale)", () => {
  assert.match(footballRoute, /\{name\} wird geladen …/);
  assert.match(sportsRoute, /\{competitions\.length\} Wettbewerben\s+geladen/);
  assert.doesNotMatch(sportsRoute + footballRoute, /Bundesliga(-Daten)? wird? geladen/);
});
