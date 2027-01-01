import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
const routes = ["routes/sports.tsx", "routes/football.tsx", "routes/match.$matchId.tsx"];
const pages = routes.map(read);
const parts = read("components/sports/SportsParts.tsx");
const mira = read("components/sports/SportsMira.tsx");
const store = read("lib/sports-store.ts");
const styles = read("components/sports/alo-sports.css");

test("all three sports pages share one look and start real data loading on the client", () => {
  for (const page of pages) {
    assert.match(page, /import "@\/components\/sports\/alo-sports\.css"/);
    assert.match(page, /ssr: false/);
    assert.match(page, /useSportsMatches\(/);
    assert.match(page, /<AppPageHeader/);
    assert.match(page, /<SportsSources/);
    // Keine kuratierten Beispieldaten in den Seiten.
    assert.doesNotMatch(page, /Dortmund|Tipps richtig|Trefferquote|74’/);
  }
});

test("the national team and the leagues keep their verified sources", () => {
  const football = read("lib/football.ts");
  for (const id of ["bl1", "bl2", "bl3", "deutschland", "premier", "laliga", "seriea", "ligue1"])
    assert.match(football, new RegExp(`id: "${id}"`));
  for (const id of ["4328", "4335", "4332", "4334"])
    assert.match(football, new RegExp(`sportsDbId: "${id}"`));
  assert.match(football, /thesportsdb\.com\/api\/v1\/json\/123/);
  assert.match(store, /sportsDbLeagueEventsPath, sportsDbLeagueResultsPath/);
  assert.match(store, /parseNationalEvents/);
});

test("loading, unreachable and empty states are told apart and offer a way on", () => {
  const [sports, football, match] = pages;
  assert.match(sports, /Die Spielpläne sind gerade nicht erreichbar/);
  assert.match(sports, /keine bestätigten Spiele in den verfügbaren Spielplänen/);
  assert.match(sports, /Gerade nicht vollständig erreichbar/);
  assert.match(sports, /Davor: \{sportsDayLabel\(before, today\)\}/);
  assert.match(sports, /Danach: \{sportsDayLabel\(after, today\)\}/);
  assert.match(football, /ist gerade nicht erreichbar/);
  assert.match(football, /noch keine Spiele eingetragen/);
  assert.match(match, /Dem Link fehlt der Wettbewerb/);
  for (const page of pages) {
    assert.match(page, /role="alert"/);
    assert.match(page, /role="status"/);
    assert.match(page, /Erneut versuchen/);
  }
});

test("source limits and privacy stay available without dominating the match list", () => {
  assert.match(parts, /<summary>Quellen und Datenschutz<\/summary>/);
  assert.match(parts, /OpenLigaDB und TheSportsDB/);
  assert.match(parts, /laufenden Spielminuten/);
  assert.match(parts, /OpenLigaDB-Daten und Wappen lädt dein Browser direkt/);
  assert.match(parts, /TheSportsDB-Daten kommen über Alo/);
  assert.match(parts, /öffentlichen Gratiszugang/);
  assert.match(store, /fetchSportsDbJson/);
  assert.match(parts, /Die Wappen gehören den jeweiligen Vereinen/);
  assert.match(mira, /Mira bekommt diese Spieldaten erst, wenn du den Knopf antippst/);
});

test("Mira only answers on request and never shows an answer to outdated data", () => {
  assert.doesNotMatch(mira, /useEffect\([^)]*(ask|start|question)\(/);
  assert.match(mira, /onClick=\{start\}/);
  assert.match(mira, /if \(!mounted\.current\) return;\s*setText/);
  assert.equal(mira.match(/isSportsAccountCurrent\(userId, epoch\)/g)?.length, 3);
  // Neue Daten, andere Liga oder anderes Konto: neuer Schlüssel, also eine frische Karte.
  assert.match(pages[1], /key=\{`\$\{competition\.id\}:\$\{plan\.confirmedAt\}:\$\{epoch\}`\}/);
  assert.match(pages[2], /matchBriefingSnapshotKey\(`\$\{competition\.id\}:\$\{epoch\}`, match/);
});

test("Alo Sports is one app entry with days and leagues, preserving legacy links", () => {
  const home = read("routes/_authenticated/index.tsx");
  const navigation = read("components/TopNav.tsx");
  const search = read("components/alo/GlobalSearch.tsx");
  const catalog = read("lib/marketplace.ts");
  assert.match(pages[1], /createFileRoute\("\/football"\)/);
  assert.match(pages[1], /Spieltage & Tabelle/);
  assert.match(navigation, /tab\("live", "Spiele", Activity, \{ to: "\/sports" \}\)/);
  assert.match(navigation, /tab\("football", "Ligen", Trophy, \{ to: "\/football" \}\)/);
  assert.match(navigation, /pathname.startsWith\("\/match\/"\)/);
  assert.match(home, /id: "sports", title: "Alo Sports"/);
  assert.doesNotMatch(home, /kind: "standard", id: "football"/);
  assert.match(home, /if \(plugin.id === "alo-football"\) continue/);
  assert.match(search, /filter\(\(hit\) => hit.id !== "alo-football"\)/);
  assert.match(search, /to="\/football"\s+search=\{\{ liga: h\.leagueId \}\}/);
  assert.match(catalog, /id: "alo-football"/);
  assert.match(catalog, /action: \{ type: "navigate", to: "\/football" \}/);
});

test("rows, stars and buttons keep a full touch area in light and dark", () => {
  const rule = (selector: string) => {
    const start = styles.indexOf(`\n${selector} {`);
    assert.ok(start >= 0, selector);
    return styles.slice(start, styles.indexOf("}", start));
  };
  assert.match(rule(".alo-sports-row"), /min-height: (2\.75|3|3\.25)rem/);
  assert.match(rule(".alo-sports-star"), /width: 2\.75rem;\s*height: 2\.75rem/);
  assert.match(rule(".alo-sports-button"), /min-height: 2\.75rem/);
  assert.match(styles, /--sp-card: light-dark\(/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(styles, /:has\(/);
  // Ohne eigenen Bezugspunkt verbreitern unsichtbare Vorlesetexte der Tabelle die ganze Seite.
  assert.match(rule(".alo-sports-table-scroll"), /position: relative;\s*overflow-x: auto/);
});
