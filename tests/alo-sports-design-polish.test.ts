import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/routes/sports.tsx", "utf8");
const css = readFileSync("src/alo-sports-compact.css", "utf8");

test("goals use the same visible theme foreground as other matchday values, including zero", () => {
  assert.match(page, /text-foreground">\{goalsCount\}/);
  assert.doesNotMatch(page, /text-white">\{goalsCount\}/);
  assert.match(
    css,
    /\.alo-sports-matchday-summary strong \{\s*color: var\(--foreground\) !important/,
  );
});

test("league selector has one scrollable row without clipped labels or blue selection", () => {
  assert.match(page, /aria-label="Ligaauswahl" tabIndex=\{0\}/);
  assert.match(page, /FOOTBALL_LEAGUES.map/);
  assert.match(page, /aria-pressed=\{entry.id === league.id\}/);
  assert.match(
    css,
    /\.alo-sports-leagues \{\s*display: flex;\s*flex-wrap: nowrap;[\s\S]*?overflow-x: auto/,
  );
  assert.match(css, /\.alo-sports-leagues button \{[\s\S]*?min-height: 44px/);
  assert.match(css, /button\[aria-pressed="true"\] \{[\s\S]*?light-dark\(#e8e8e8, #242424\)/);
});

test("source limitations and privacy are still available but no longer dominate the match list", () => {
  assert.match(page, /Kein Live-Spiel in den geladenen Daten/);
  assert.match(page, /<summary>Datenhinweis<\/summary>[\s\S]*?laufende Spielminuten bietet/);
  assert.match(page, /<summary>Quellen, Datenstand und Datenschutz<\/summary>/);
  assert.match(page, /Cloud-Synchronisierung/);
  assert.match(page, /Mira erhält diese Spieldaten erst, wenn du den zugehörigen\s+Button/);
});

test("neutral Sports family dock is scoped to the three public sports screens", () => {
  assert.match(
    css,
    /\.alo-public-app-shell:has\(main:is\(\.alo-sports-compact, \[data-studio-football\], \[data-studio-match\]\)\)/,
  );
  assert.match(
    css,
    /\.homebar-link:is\(\.is-active, \[aria-current="page"\]\) \{[\s\S]*?box-shadow: none !important/,
  );
  assert.match(css, /\.homebar-icon \{\s*color: currentColor !important/);
  for (const path of ["src/routes/football.tsx", "src/routes/match.$matchId.tsx"]) {
    assert.match(readFileSync(path, "utf8"), /import "@\/alo-sports-compact.css"/);
  }
  assert.match(css, /padding-block-end: max\(6rem, var\(--homebar-bottom-space, 0px\)\)/);
});

test("Alo Sports is one app entry with overview and matchday views, preserving legacy links", () => {
  const football = readFileSync("src/routes/football.tsx", "utf8");
  const home = readFileSync("src/routes/_authenticated/index.tsx", "utf8");
  const navigation = readFileSync("src/components/TopNav.tsx", "utf8");
  const globalSearch = readFileSync("src/components/alo/GlobalSearch.tsx", "utf8");
  const catalog = readFileSync("src/lib/marketplace.ts", "utf8");
  assert.match(football, /createFileRoute\("\/football"\)/);
  assert.match(football, /Spieltage & Tabelle/);
  assert.match(football, /id="football-tabelle"/);
  assert.match(navigation, /tab\("live", "Übersicht", Activity, \{ to: "\/sports" \}\)/);
  assert.match(navigation, /tab\("football", "Spieltage", Trophy, \{ to: "\/football" \}\)/);
  assert.match(navigation, /pathname.startsWith\("\/match\/"\)/);
  assert.match(home, /id: "sports", title: "Alo Sports"/);
  assert.doesNotMatch(home, /kind: "standard", id: "football"/);
  assert.match(home, /if \(plugin.id === "alo-football"\) continue/);
  assert.match(globalSearch, /filter\(\(hit\) => hit.id !== "alo-football"\)/);
  assert.match(globalSearch, /FOOTBALL_LEAGUE_HITS/);
  assert.match(catalog, /id: "alo-football"/);
  assert.match(catalog, /action: \{ type: "navigate", to: "\/football" \}/);
});
