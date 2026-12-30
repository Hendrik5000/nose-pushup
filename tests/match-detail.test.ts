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
  // Unsichere Adressen werden nur verschlüsselt geladen, nie über http.
  assert.equal(sparse.homeIcon, "https://insecure.test/x.png");
  assert.equal(sparse.awayIcon, null);
  assert.equal(sparse.halfTime, null);
  // Laufscore wird auch aus Zeichenketten ehrlich abgeleitet.
  assert.equal(sparse.scorers[0]?.scoreHome, 1);
  assert.equal(sparse.scorers[0]?.scoreAway, 0);
});

test("the match detail route renders real data with honest limits", () => {
  const route = readFileSync(resolve(root(), "src/routes/match.$matchId.tsx"), "utf8");
  const days = readFileSync(resolve(root(), "src/lib/sports-days.ts"), "utf8");
  assert.match(route, /createFileRoute\("\/match\/\$matchId"\)/);
  assert.match(route, /ssr: false/);
  assert.match(route, /comp: typeof search\.comp === "string" \? search\.comp : undefined/);
  assert.match(route, /Number\.isInteger\(season\)/);
  assert.match(route, /sportsCompetition\(comp\)/);
  assert.match(route, /halfTime/);
  assert.match(route, /formatFootballScorer/);
  assert.match(route, /sportsMatchState\(match\)/);
  assert.match(days, /footballMatchProgress/);
  assert.doesNotMatch(route, /Aus Ansetzungszeit abgeleitet/);
  assert.match(route, /Status nicht bestätigt/);
  assert.match(route, /Spielstand nicht gemeldet/);
  assert.match(route, /Aufstellungen, Ballbesitz und Schüsse gibt es bei OpenLigaDB nicht/);
  assert.match(route, /Spiel nicht gefunden/);
  assert.match(route, /role="alert"/);
});

test("every match row uses the one guarded link to the detail route", () => {
  const read = (file: string) => readFileSync(resolve(root(), "src/" + file), "utf8");
  const parts = read("components/sports/SportsParts.tsx");
  assert.match(parts, /const link = sportsMatchLink\(match\);/);
  assert.match(parts, /\{link \? \(\s*<Link \{\.\.\.link\}/);
  assert.match(read("lib/sports-catalog.ts"), /isClickableFootballMatch\(match\)/);
  for (const route of ["routes/sports.tsx", "routes/football.tsx"]) {
    assert.match(read(route), /<SportsMatchCard/);
    assert.doesNotMatch(read(route), /`\/match\//);
  }
});

function root(): string {
  return process.cwd();
}
test("the match detail page shares the visible-only refresh and keeps loaded statistics", () => {
  const route = readFileSync(resolve(root(), "src/routes/match.$matchId.tsx"), "utf8");
  assert.match(route, /useSportsAutoRefresh\(\[planId\]\);/);
  assert.doesNotMatch(route, /setInterval/);
  assert.match(route, /snapshot=\{statistics\} onLoaded=\{setStatistics\}/);
});
