import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  formatKickOff,
  normalizeFootballKickoff,
  parseFootballMatches,
  parseNationalEvents,
} from "../src/lib/football";

test("kickoff never makes date-only or ambiguous local values into midnight", () => {
  assert.equal(normalizeFootballKickoff("2026-12-23", true), null);
  assert.equal(normalizeFootballKickoff("2026-02-30T12:00:00Z"), null);
  assert.equal(normalizeFootballKickoff("2026-12-23T12:00"), null);
  assert.equal(normalizeFootballKickoff("2026-12-23T12:00", true), "2026-12-23T12:00Z");
  assert.equal(normalizeFootballKickoff("2026-12-23T12:00:00Z", true), "2026-12-23T12:00:00Z");
  assert.equal(formatKickOff("2026-12-23"), "Termin offen");
});

test("kickoff is the same instant in distinct display zones", () => {
  const ts = "2026-12-23T19:30:00Z";
  assert.match(formatKickOff(ts, "Europe/Berlin", true), /20:30/);
  assert.match(formatKickOff(ts, "America/New_York", true), /14:30/);
  assert.notEqual(
    formatKickOff(ts, "Europe/Berlin", true),
    formatKickOff(ts, "America/New_York", true),
  );
});

test("source parser keeps unknown kickoff and does not append duplicate timezone", () => {
  const match = {
    matchID: 1,
    team1: { teamName: "A" },
    team2: { teamName: "B" },
    matchDateTimeUTC: "2026-12-23",
    matchDateTime: "2026-12-23T00:00",
  };
  assert.equal(parseFootballMatches([match])[0].kickOffUtc, null);
  assert.equal(
    parseFootballMatches([{ ...match, matchDateTimeUTC: "2026-12-23T18:00" }])[0].kickOffUtc,
    "2026-12-23T18:00Z",
  );
  const events = parseNationalEvents({
    events: [
      {
        idEvent: "12",
        strHomeTeam: "A",
        strAwayTeam: "B",
        strTimestamp: "2026-12-23T19:30:00Z",
        strStatus: "AET",
      },
    ],
  });
  assert.equal(events[0].kickOffUtc, "2026-12-23T19:30:00Z");
  assert.equal(events[0].finished, true);
});

test("sports labels home and away and exposes additional loaded favorite matches", () => {
  const route = readFileSync("src/routes/sports.tsx", "utf8");
  assert.match(route, />Heim<\//);
  assert.match(route, />Auswärts<\//);
  assert.match(route, /favoriteMatches.slice\(5\)/);
  assert.match(route, /formatKickOff\(match.kickOffUtc, undefined, true\)/);
});
