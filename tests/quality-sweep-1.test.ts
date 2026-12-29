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

test("Sports- und Fußball-Routen preconnecten ihre echten Datenquellen", () => {
  const football = read("routes/football.tsx");
  const sports = read("routes/sports.tsx");
  const match = read("routes/match.$matchId.tsx");
  for (const route of [football, match]) {
    assert.match(route, /rel: "preconnect", href: "https:\/\/api\.openligadb\.de"/);
  }
  assert.match(sports, /rel: "preconnect", href: "https:\/\/api\.openligadb\.de"/);
  assert.match(sports, /rel: "preconnect", href: "https:\/\/www\.thesportsdb\.com"/);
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

test("Abgekürzte Namen bleiben in Podesten und Tabellen voll lesbar (title-Tooltip)", () => {
  const leaderboard = read("routes/_authenticated/leaderboard.tsx");
  const clubs = read("routes/_authenticated/clubs.tsx");
  const battleLeague = read("routes/_authenticated/battle-league.tsx");
  const season = read("routes/_authenticated/season.tsx");
  const standings = read("components/sports/StandingsTable.tsx");
  assert.match(leaderboard, /title=\{p\.display_name \|\| "Ohne Namen"\}/);
  assert.match(clubs, /title=\{m\.display_name \?\? "Athlet"\}/);
  assert.match(battleLeague, /title=\{p\.display_name \|\| "Ohne Namen"\}/);
  assert.match(battleLeague, /title=\{r\.name\}/);
  // The season list breaks a long name into a second line instead of cutting it off.
  assert.doesNotMatch(season, /truncate[^>]*>\s*\{names\[/);
  assert.match(
    readFileSync(new URL("../src/alo-season-compact.css", import.meta.url), "utf8"),
    /\.alo-season-ranking li \{[^}]*overflow-wrap: break-word/,
  );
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
