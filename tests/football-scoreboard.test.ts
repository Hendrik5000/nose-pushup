import assert from "node:assert/strict";
import test from "node:test";
import {
  footballScoreSummary,
  footballTeamInitials,
  parseFootballMatches,
  parseNationalEvents,
} from "../src/lib/football";
const fixture = {
  matchID: 1,
  matchIsFinished: true,
  team1: { teamName: "Heimtest" },
  team2: { teamName: "Gasttest" },
  matchResults: [
    { resultTypeID: 1, pointsTeam1: 1, pointsTeam2: 0 },
    { resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 1 },
  ],
};
test("half-time alone is never shown as final or running score", () => {
  const match = parseFootballMatches([{ ...fixture, matchResults: [fixture.matchResults[0]] }])[0];
  assert.deepEqual(match.halfTime, { home: 1, away: 0 });
  assert.equal(match.homeGoals, null);
  assert.deepEqual(footballScoreSummary(match), {
    score: "– : –",
    label: "Endstand",
    outcome: null,
    missing: true,
  });
  assert.deepEqual(footballScoreSummary({ ...match, finished: false, status: "2H" }), {
    score: "– : –",
    label: "Spielstand",
    outcome: null,
    missing: true,
  });
});
test("outcome is explicit text and unavailable outside confirmed final result", () => {
  const match = parseFootballMatches([fixture])[0];
  assert.deepEqual(footballScoreSummary(match), {
    score: "2 : 1",
    label: "Endstand",
    outcome: "Sieg: Heimtest",
    missing: false,
  });
  assert.equal(
    footballScoreSummary({ ...match, homeGoals: 1, awayGoals: 1 }).outcome,
    "Unentschieden",
  );
  assert.equal(
    footballScoreSummary({ ...match, homeGoals: 0, awayGoals: 1 }).outcome,
    "Sieg: Gasttest",
  );
  assert.equal(footballScoreSummary({ ...match, finished: false, status: "2H" }).outcome, null);
  assert.equal(
    footballScoreSummary({ ...match, finished: false, status: "Cancelled" }).score,
    "– : –",
  );
  assert.equal(
    footballScoreSummary({ ...match, homeGoals: 0, awayGoals: 0 }).outcome,
    "Unentschieden",
  );
});
test("invalid national scores and missing crest names remain unknown", () => {
  const [match] = parseNationalEvents({
    events: [
      {
        idEvent: "12",
        strHomeTeam: "Heim",
        strAwayTeam: "Gast",
        strStatus: "FT",
        intHomeScore: "-1",
        intAwayScore: "1.5",
      },
    ],
  });
  assert.equal(match.homeGoals, null);
  assert.equal(match.awayGoals, null);
  assert.equal(footballTeamInitials("Borussia Dortmund"), "BD");
  assert.equal(footballTeamInitials("  1. FC Köln  "), "1FK");
  assert.equal(footballTeamInitials(""), "–");
});
