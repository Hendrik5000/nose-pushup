import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMatchBriefingPrompt,
  matchBriefingSnapshotKey,
  matchBriefingSourceLabel,
  MIRA_MATCH_BRIEFING_SYSTEM,
  type MatchBriefingSource,
} from "../src/lib/mira-sports-briefing";
const match = {
  id: 101,
  home: "Heim",
  away: "Gast",
  kickOffUtc: "2026-12-23T12:00:00Z",
  finished: true,
  homeGoals: 2,
  awayGoals: 1,
};
const source: MatchBriefingSource = {
  source: "OpenLigaDB",
  confirmedAt: Date.parse("2026-12-23T12:30:00Z"),
  partial: false,
};

test("selected game ID and exact source retrieval scope accompany the facts", () => {
  const fact = JSON.parse(buildMatchBriefingPrompt("Testliga", match, source).split("\n").at(-1)!);
  assert.equal(fact.spielId, 101);
  assert.equal(fact.quelle, "OpenLigaDB");
  assert.equal(fact.letzterVollständigerAbruf, "2026-12-23T12:30:00.000Z");
  assert.equal(fact.abrufUnvollständig, false);
  assert.deepEqual(fact.ergebnis, [2, 1]);
  const missing = JSON.parse(
    buildMatchBriefingPrompt(
      "Testliga",
      { ...match, id: "Heim-Gast", finished: false, status: "Postponed" },
      { ...source, confirmedAt: null, partial: true },
    )
      .split("\n")
      .at(-1)!,
  );
  assert.equal(missing.spielId, null);
  assert.equal(missing.ergebnis, null);
  assert.equal(missing.letzterVollständigerAbruf, null);
  assert.match(
    matchBriefingSourceLabel({ ...source, confirmedAt: null, partial: true }),
    /Abruf unvollständig/,
  );
  assert.match(matchBriefingSourceLabel({ ...source, confirmedAt: null }), /nicht bestätigt/);
  assert.match(MIRA_MATCH_BRIEFING_SYSTEM, /Ballbesitz, Schüsse und Aufstellungen/);
});

test("same teams cannot share replies across game ID, score, fetch scope or provider", () => {
  const key = matchBriefingSnapshotKey("bl1:0", match, source);
  assert.equal(key, matchBriefingSnapshotKey("bl1:0", { ...match }, source));
  assert.notEqual(key, matchBriefingSnapshotKey("bl1:0", { ...match, id: 102 }, source));
  assert.notEqual(key, matchBriefingSnapshotKey("bl1:0", { ...match, homeGoals: 3 }, source));
  assert.notEqual(key, matchBriefingSnapshotKey("bl1:1", match, source));
  assert.notEqual(key, matchBriefingSnapshotKey("bl1:0", match, { ...source, partial: true }));
  assert.notEqual(
    key,
    matchBriefingSnapshotKey("bl1:0", match, { ...source, source: "TheSportsDB" }),
  );
});

test("only already-loaded matching event statistics enter the explicit Mira request", () => {
  const matchWithStats = { ...match, sportsDbEventId: "101" };
  const snapshot = {
    source: "TheSportsDB" as const,
    eventId: "101",
    confirmedAt: Date.parse("2026-12-23T12:45:00Z"),
    stats: [
      { key: "possession", label: "Ballbesitz", home: 60, away: 40, unit: "%" as const },
      { key: "shots", label: "Schüsse", home: 10, away: 0, unit: "" as const },
      { key: "fouls", label: "Fouls", home: -1, away: 4, unit: "" as const },
      { key: "unknown", label: "Unknown", home: 1, away: 4, unit: "" as const },
    ],
  };
  const facts = (m: typeof matchWithStats, stats?: typeof snapshot) =>
    JSON.parse(buildMatchBriefingPrompt("Test", m, source, stats).split("\n").at(-1)!);
  assert.equal(facts(matchWithStats).weitereSpielstatistiken, null);
  const loaded = facts(matchWithStats, snapshot).weitereSpielstatistiken;
  assert.equal(loaded.quelle, "TheSportsDB");
  assert.equal(loaded.abgerufen, "2026-12-23T12:45:00.000Z");
  assert.deepEqual(loaded.werte, [
    { merkmal: "possession", heim: 60, gast: 40, einheit: "%" },
    { merkmal: "shots", heim: 10, gast: 0, einheit: "Anzahl" },
  ]);
  assert.equal(
    facts({ ...matchWithStats, sportsDbEventId: "102" }, snapshot).weitereSpielstatistiken,
    null,
  );
  assert.equal(
    facts({ ...matchWithStats, finished: false }, snapshot).weitereSpielstatistiken,
    null,
  );
  assert.equal(
    facts(matchWithStats, { ...snapshot, confirmedAt: NaN }).weitereSpielstatistiken,
    null,
  );
  assert.equal(facts(matchWithStats, { ...snapshot, stats: [] }).weitereSpielstatistiken, null);
  assert.notEqual(
    matchBriefingSnapshotKey("bl1:0", matchWithStats, source),
    matchBriefingSnapshotKey("bl1:0", matchWithStats, source, snapshot),
  );
});
