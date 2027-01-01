import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("Öffentliche Apps haben einen ehrlichen Error-Boundary statt weißer Seite", () => {
  const shell = read("components/StandaloneAppShell.tsx");
  assert.match(shell, /AloErrorBoundary/);
  assert.match(shell, /section="Diese Seite"/);
  // Gilt für football, sports, match und marketplace — alle nutzen StandaloneAppShell.
  for (const route of [
    "routes/football.tsx",
    "routes/sports.tsx",
    "routes/match.$matchId.tsx",
    "routes/marketplace.tsx",
  ]) {
    assert.match(read(route), /StandaloneAppShell/);
  }
});

test("Sport-Routen preconnecten nur direkt im Browser geladene Datenquellen", () => {
  const football = read("routes/football.tsx");
  const sports = read("routes/sports.tsx");
  const match = read("routes/match.$matchId.tsx");
  for (const route of [football, sports, match]) {
    assert.match(route, /rel: "preconnect", href: "https:\/\/api\.openligadb\.de"/);
    assert.doesNotMatch(
      route,
      /rel: "(?:preconnect|dns-prefetch)", href: "https:\/\/www\.thesportsdb\.com"/,
    );
  }
  assert.match(read("lib/sports-store.ts"), /fetchSportsDbJson\(/);
  assert.match(
    read("lib/sportsdb-client.ts"),
    /fetchSportsDbPublic\(\{ data: \{ path \}, signal \}\)/,
  );
});

test("Fehlerberichte: kein blockierendes alert(), ehrliche Inline-Statusmeldung", () => {
  const panel = read("components/ErrorReportsPanel.tsx");
  assert.doesNotMatch(panel, /alert\(/);
  assert.match(panel, /role="status"/);
  assert.match(panel, /Fehlerberichte kopiert\. Pr\u00fcfe den Inhalt/);
  assert.match(panel, /Kopieren nicht m\u00f6glich\. Erlaube die Zwischenablage/);
});

test("Unter dem Falz liegende Bilder laden lazy", () => {
  assert.match(read("components/alo/MiraRunwareTools.tsx"), /loading="lazy"/);
  assert.match(read("components/browser/AloBrowser.tsx"), /loading="lazy"/);
  assert.match(read("components/chat/NexusFriendFeatures.tsx"), /loading="lazy"/);
  assert.match(read("components/mira/MiraAttachments.tsx"), /loading="lazy"/);
});

test("Eingebettetes YouTube-Video im AloBrowser hat einen zugänglichen Titel", () => {
  assert.match(read("components/browser/AloBrowser.tsx"), /title="Eingebettetes YouTube-Video"/);
});

test("Namen bleiben in Podesten und Tabellen voll lesbar", () => {
  const leaderboard = read("routes/_authenticated/leaderboard.tsx");
  const clubs = read("routes/_authenticated/clubs.tsx");
  const battleLeague = read("routes/_authenticated/battle-league.tsx");
  const season = read("routes/_authenticated/season.tsx");
  const standings = read("components/sports/StandingsTable.tsx");
  // Every ranking uses the one list, which breaks a long name instead of cutting it off.
  for (const page of [leaderboard, clubs, battleLeague, season]) {
    assert.match(page, /<Standings/);
    assert.doesNotMatch(page, /truncate/);
  }
  const css = read("components/compete/standings.css");
  assert.match(css, /overflow-wrap: break-word/);
  assert.doesNotMatch(css, /ellipsis|nowrap/);
  assert.match(standings, /title=\{row\.name\}/);
});

test("Spieldetail-Überschrift bricht lange Teamnamen um statt sie abzuschneiden", () => {
  const match = read("routes/match.$matchId.tsx");
  assert.match(match, /<AppPageHeader/);
  const header = read("components/alo/alo-page-header.css");
  assert.match(header, /-title h1 \{[^}]*overflow-wrap: break-word/);
  assert.doesNotMatch(match, /truncate text-2xl font-bold/);
});

test("Ladezustände werden von Screenreadern angesagt (aria-live polite)", () => {
  // role="status" ist eine höfliche Live-Region.
  assert.match(read("routes/sports.tsx"), /<p role="status">[\s\S]{0,120}?geladen …/);
  assert.match(read("routes/football.tsx"), /<p role="status">\{name\} wird geladen …/);
  assert.match(read("components/alo/LoadProblem.tsx"), /<p role="status">/);
  assert.match(read("routes/_authenticated/exercises.tsx"), /<LoadWaiting /);
  assert.match(read("routes/_authenticated/programs.tsx"), /<LoadWaiting /);
});
