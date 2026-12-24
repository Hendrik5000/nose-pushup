import assert from "node:assert/strict";
import test from "node:test";
import {
  parseFootballMatches,
  formatFootballScorer,
  formatFootballScorerTime,
} from "../src/lib/football";
import {
  buildMatchBriefingPrompt,
  buildSportsBriefingContext,
} from "../src/lib/mira-sports-briefing";

const fixture = {
  matchID: 1,
  matchIsFinished: true,
  team1: { teamId: 7, teamName: "Heimtest" },
  team2: { teamId: 9, teamName: "Gasttest" },
  matchResults: [{ resultTypeID: 2, pointsTeam1: null, pointsTeam2: 3 }],
  goals: [
    {
      goalGetterName: "Zeit fehlt",
      matchMinute: null,
      scoringTeamId: null,
      scoreTeam1: null,
      scoreTeam2: "",
      isOwnGoal: null,
    },
    { goalGetterName: "Zweiter Abschnitt", matchMinute: 46, scoringTeamId: 7, isOwnGoal: false },
    {
      goalGetterName: "Nachspielzeit",
      matchMinute: "45+2",
      scoringTeamId: 9,
      isOwnGoal: true,
      scoreTeam1: "0",
      scoreTeam2: "1",
    },
    { goalGetterName: "Keine Team-ID", matchMinute: 12, scoringTeamId: 555 },
    { goalGetterName: "Ende", matchMinute: "90+4", scoringTeamId: 9 },
    { goalGetterName: "Falsche Zeit", matchMinute: -2, scoringTeamId: 9 },
  ],
};

test("sorts sourced minutes with stoppage time and separates undated goals", () => {
  const match = parseFootballMatches([fixture])[0];
  const goals = match.scorers!;
  assert.deepEqual(goals.map(formatFootballScorerTime), [
    "12'",
    "45+2'",
    "46'",
    "90+4'",
    "Zeit nicht verfügbar",
    "Zeit nicht verfügbar",
  ]);
  assert.equal(goals[0].team, "unknown");
  assert.equal(goals[0].own, null);
  assert.match(formatFootballScorer(goals[0]), /Team nicht gemeldet/);
  assert.match(formatFootballScorer(goals[0]), /Torart nicht gemeldet/);
  assert.match(formatFootballScorer(goals[1]), /Eigentor/);
  assert.equal(goals[1].scoreHome, 0);
  assert.equal(goals[1].scoreAway, 1);
  assert.equal(goals[4].scoreHome, null);
  assert.equal(goals[4].scoreAway, null);
  assert.equal(goals[2].own, false);
  assert.equal(match.homeGoals, null);
  assert.equal(match.awayGoals, null);
});

test("Mira never receives a fabricated 0:0 or inferred scorer team", () => {
  const match = parseFootballMatches([fixture])[0];
  const facts = JSON.parse(buildMatchBriefingPrompt("Test", match).split("\n").at(-1)!);
  assert.equal(facts.ergebnis, null);
  assert.equal(facts.tore[0].team, null);
  assert.equal(facts.tore[0].eigentor, null);
  assert.equal(facts.tore[1].minute, "45+2");
  assert.equal(facts.tore[4].minute, null);
  const context = buildSportsBriefingContext({ leagueName: "Test", table: [], matches: [match] });
  assert.match(context!, /Spielstand nicht gemeldet/);
  assert.doesNotMatch(context!, /0:0/);
});
