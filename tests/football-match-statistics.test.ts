import assert from "node:assert/strict";
import { test } from "node:test";
import { parseNationalEvents } from "../src/lib/football";
import {
  parseSportsDbMatchStats,
  scoreboardStatistics,
  sportsDbEventStatsPath,
} from "../src/lib/football-match-statistics";

const eventId = "1032723";
const row = (strStat: string, intHome: string, intAway: string, idEvent = eventId) => ({
  idEvent,
  strStat,
  intHome,
  intAway,
});

test("TheSportsDB statistics keep possession, shots and corners tied to the exact event", () => {
  const values = parseSportsDbMatchStats(
    {
      eventstats: [
        row("Corner Kicks", "0", "7"),
        row("Shots on Goal", "11", "8"),
        row("Ball Possession", "62%", "38%"),
        row("Total Shots", "18", "14"),
        row("Fouls", "12", "9", "777"),
      ],
    },
    eventId,
  );
  assert.deepEqual(
    values.map(({ key, home, away, unit }) => [key, home, away, unit]),
    [
      ["possession", 62, 38, "%"],
      ["shots", 18, 14, ""],
      ["on-target", 11, 8, ""],
      ["corners", 0, 7, ""],
    ],
  );
});

test("missing and implausible data are not replaced with invented percentages", () => {
  assert.deepEqual(
    parseSportsDbMatchStats(
      {
        eventstats: [
          row("Ball Possession", "63", "25"),
          row("Fouls", "", "2"),
          row("Shots on Goal", "-1", "5"),
        ],
      },
      eventId,
    ),
    [],
  );
  assert.deepEqual(parseSportsDbMatchStats({ eventstats: null }, eventId), []);
  assert.equal(sportsDbEventStatsPath("123&other=456"), null);
  assert.equal(sportsDbEventStatsPath(eventId), "lookupeventstats.php?id=1032723");
  assert.deepEqual(
    scoreboardStatistics({ finished: false, homeGoals: 0, awayGoals: 0, halfTime: null }),
    [],
  );
  assert.deepEqual(
    scoreboardStatistics({ finished: true, homeGoals: 0, awayGoals: 0, halfTime: null })[0],
    {
      key: "goals",
      label: "Tore",
      home: 0,
      away: 0,
      unit: "",
    },
  );
});

test("only provider event IDs cross into the statistics endpoint", () => {
  const r = parseNationalEvents({
    events: [
      { idEvent: eventId, strHomeTeam: "A", strAwayTeam: "B" },
      { strHomeTeam: "C", strAwayTeam: "D" },
      { idEvent: "wrong", strHomeTeam: "E", strAwayTeam: "F" },
    ],
  });
  assert.deepEqual(
    r.map((m) => m.sportsDbEventId),
    [eventId, undefined, undefined],
  );
});
