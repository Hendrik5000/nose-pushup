import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseFootballMatches } from "../src/lib/football";

const matchFixture = {
  matchID: 12345,
  matchIsFinished: true,
  matchDateTimeUTC: "2026-02-14T14:30:00Z",
  team1: {
    teamId: 40,
    teamName: "FC Bayern München",
    teamIconUrl: "https://example.test/bayern.png",
  },
  team2: {
    teamId: 9,
    teamName: "Borussia Dortmund",
    teamIconUrl: "data:image/png;base64,AAAA",
  },
  group: { groupName: "12. Spieltag", groupOrderID: 12 },
  matchResults: [
    { resultTypeID: 1, pointsTeam1: 1, pointsTeam2: 0 },
    { resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 1 },
  ],
  goals: [
    {
      goalGetterName: "Harry Kane",
      matchMinute: 24,
      isOwnGoal: false,
      isOvertime: false,
      scoringTeamId: 40,
      scoreTeam1: 1,
      scoreTeam2: 0,
    },
    {
      goalGetterName: "Serhou Guirassy",
      matchMinute: 78,
      isOwnGoal: false,
      isOvertime: false,
      scoringTeamId: 9,
      scoreTeam1: 2,
      scoreTeam2: 1,
    },
  ],
};

test("parseFootballMatches exposes https-only icons, half-time and running scores", () => {
  const [match] = parseFootballMatches([matchFixture]);
  assert.ok(match);
  assert.equal(match.homeIcon, "https://example.test/bayern.png");
  // base64-Icons werden bewusst nicht angezeigt — nur https.
  assert.equal(match.awayIcon, null);
  assert.deepEqual(match.halfTime, { home: 1, away: 0 });
  assert.equal(match.homeGoals, 2);
  assert.equal(match.awayGoals, 1);
  assert.equal(match.scorers.length, 2);
  assert.deepEqual(
    match.scorers.map((scorer) => [
      scorer.name,
      scorer.minute,
      scorer.team,
      scorer.scoreHome,
      scorer.scoreAway,
    ]),
    [
      ["Harry Kane", 24, "home", 1, 0],
      ["Serhou Guirassy", 78, "away", 2, 1],
    ],
  );
});

test("parseFootballMatches stays honest when icons, half-time or scores are missing", () => {
  const [sparse] = parseFootballMatches([
    {
      ...matchFixture,
      team1: { teamId: 40, teamName: "FC Bayern", teamIconUrl: "http://insecure.test/x.png" },
      team2: { teamId: 9, teamName: "BVB" },
      matchResults: [],
      goals: [
        {
          goalGetterName: "Harry Kane",
          matchMinute: 24,
          scoringTeamId: 40,
          scoreTeam1: "1",
          scoreTeam2: "0",
        },
      ],
    },
  ]);
  assert.ok(sparse);
  assert.equal(sparse.homeIcon, null);
  assert.equal(sparse.awayIcon, null);
  assert.equal(sparse.halfTime, null);
  // Laufscore wird auch aus Zeichenketten ehrlich abgeleitet.
  assert.equal(sparse.scorers[0]?.scoreHome, 1);
  assert.equal(sparse.scorers[0]?.scoreAway, 0);
});

test("the match detail route renders real data with honest limits", () => {
  const route = readFileSync(resolve(root(), "src/routes/match.$matchId.tsx"), "utf8");
  assert.match(route, /createFileRoute\("\/match\/\$matchId"\)/);
  assert.match(route, /ssr: false/);
  assert.match(route, /get\("comp"\)/);
  assert.match(route, /get\("season"\)/);
  assert.match(route, /FOOTBALL_OPENLIGADB_COMPETITIONS/);
  assert.match(route, /parseFootballMatches/);
  assert.match(route, /halfTime/);
  assert.match(route, /formatFootballScorer/);
  assert.match(route, /footballMatchProgress/);
  assert.doesNotMatch(route, /Aus Ansetzungszeit abgeleitet/);
  assert.match(route, /Status nicht bestätigt/);
  assert.match(route, /Aufstellungen, Ballbesitz oder/);
  assert.match(route, /bietet die Quelle nicht/);
  assert.match(route, /daf\u00fcr erfinden wir nichts/);
  assert.match(route, /Datensatz nicht gefunden/);
  assert.match(route, /role="alert"/);
});

test("sports and football link matches to the detail route", () => {
  const rootDir = root();
  const sports = readFileSync(resolve(rootDir, "src/routes/sports.tsx"), "utf8");
  assert.match(sports, /function MatchRow/);
  assert.match(sports, /`\/match\/\$\{match\.id\}\?comp=\$\{league\.id\}&season=\$\{season\}`/);
  // Detail-Links nur für OpenLigaDB-Wettbewerbe — TheSportsDB hat keine Detaildaten.
  assert.match(sports, /league\.source === "openligadb" && league\.id !== "deutschland"/);
  assert.match(sports, /footballTableZone\(league\.id, row\.position\)/);
  assert.match(sports, /ZONE_TEXT_STYLES/);
  const football = readFileSync(resolve(rootDir, "src/routes/football.tsx"), "utf8");
  assert.match(football, /function matchDetailHref/);
  assert.match(football, /detailHref/);
  assert.match(football, /Spieldetails: \$\{match\.home\} gegen \$\{match\.away\}/);
});

function root(): string {
  return process.cwd();
}
test("the match detail page auto-refreshes only visibly and only while the match is undecided", () => {
  const route = readFileSync(resolve(root(), "src/routes/match.$matchId.tsx"), "utf8");
  assert.match(route, /FOOTBALL_MATCH_REFRESH_INTERVAL_MS = 60_000/);
  assert.match(route, /document\.visibilityState !== "visible"\) return;/);
  // Beendete Spiele werden nicht weiter abgefragt — kein Hintergrund-Polling.
  assert.match(route, /footballMatchProgress\(current\) === "finished"\) return;/);
  assert.match(route, /window\.clearInterval\(timer\)/);
  assert.match(route, /aktualisiert sich diese Seite alle 60 Sekunden/);
});
