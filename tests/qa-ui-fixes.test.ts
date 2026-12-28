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

test("Football-Route guardet detailHref und filtert unvollständige Karten weg", () => {
  assert.match(footballRoute, /isClickableFootballMatch/);
  assert.match(footballRoute, /sonst entstehen tote URLs wie \/match\/undefined/);
  assert.match(footballRoute, /renderClickableCards/);
  assert.match(footballRoute, /\.filter\(isClickableFootballMatch\)/);
});

test("Sports-Route nutzt denselben Guard für Detail-Links", () => {
  assert.match(sportsRoute, /isClickableFootballMatch/);
  assert.match(
    sportsRoute,
    /isDetailLeague &&\s+typeof match.id === "number" &&\s+Number.isSafeInteger\(match.id\) &&\s+match.id > 0 &&\s+isClickableFootballMatch\(match\)/,
  );
});

test("Ladehang ist behoben: Fetch-Timeout und .catch setzen loading in beiden Routen zurück", () => {
  assert.equal(FOOTBALL_FETCH_TIMEOUT_MS, 12_000);
  for (const route of [footballRoute, sportsRoute]) {
    assert.match(route, /FOOTBALL_FETCH_TIMEOUT_MS/);
    assert.match(route, /Promise\.race/);
    // Ein Fehler-Pfad darf loading nie einfrieren.
    assert.match(route, /\.catch\(\(\) => \{[\s\S]*?setLoading\(false\);[\s\S]*?\}\);/);
  }
});

test("Öffentliche Apps respektieren die feste Unter-Navigation in jedem Layout", () => {
  assert.match(
    css,
    /html\[data-navigation-visible="true"\]\[data-navigation-layout="bottom"\] \.alo-public-app-shell/,
  );
  assert.match(css, /padding-bottom: var\(--homebar-bottom-space/);
});

test("Anmeldung behält Glas-Karten, Sports nutzt eine kompakte neutrale Spielkarte", () => {
  assert.match(css, /\.alo-glass-card \{[\s\S]*?var\(--alo-site-glass\)/);
  assert.match(css, /backdrop-filter: blur\(14px\) saturate\(1\.25\)/);
  assert.match(sportsRoute, /alo-sports-highlight/);
  assert.doesNotMatch(sportsRoute, /alo-glass-card/);
  assert.match(authRoute, /alo-glass-card/);
  // Kennzahlenfläche: kein dunkelgrünes Einzelfarbe-Slab mehr, Theme-Tokens statt dessen.
  assert.doesNotMatch(sportsRoute, /linear-gradient\(135deg,#102c2b/);
  assert.doesNotMatch(sportsRoute, /bg-card\/70 p-5 shadow-sm backdrop-blur-sm sm:p-7/);
});

test("Fußball-Ergebniskarten: Teams und Spielstand zuerst, Zusatzinfos ruhig darunter", () => {
  const bodyIndex = footballRoute.indexOf("Teams und Spielstand zuerst");
  assert.ok(bodyIndex > 0, "Kommentar zur Karten-Hierarchie fehlt");
  const teamsGrid = footballRoute.indexOf(
    'grid grid-cols-[1fr_auto_1fr] items-center gap-2"',
    bodyIndex,
  );
  const metaRow = footballRoute.indexOf(
    "mt-2 flex items-center justify-between gap-2 text-[11px]",
    bodyIndex,
  );
  assert.ok(teamsGrid > 0 && metaRow > teamsGrid, "Meta-Zeile muss unter den Teams stehen");
  // Vereinsnamen umbrechen statt abschneiden.
  assert.doesNotMatch(footballRoute, /min-w-0 truncate text-right text-sm font-semibold/);
  assert.match(footballRoute, /min-w-0 break-words text-right text-sm font-semibold leading-tight/);
  // Torschützen einklappbar und größer als vorher.
  assert.match(footballRoute, /<details className="mt-2 rounded-lg bg-muted\/40 px-2\.5 py-1\.5">/);
  assert.match(footballRoute, /Torschützen \(\{scorers\.length\}\)/);
  assert.match(footballRoute, /text-xs leading-4 text-muted-foreground/);
  // Tabelle schneller erreichbar.
  assert.match(footballRoute, /href="#football-tabelle"/);
  assert.match(footballRoute, /id="football-tabelle"/);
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

test("Sports-Ladezeile nennt die tatsächlich geladene Liga (keine Bundesliga-Pauschale)", () => {
  assert.match(sportsRoute, /\{league\.name\}-Daten werden geladen/);
  assert.doesNotMatch(sportsRoute, /Bundesliga-Daten werden geladen/);
});
