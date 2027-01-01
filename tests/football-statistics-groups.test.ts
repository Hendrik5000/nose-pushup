import assert from "node:assert/strict";
import test from "node:test";
import { nationalApiUrl } from "../src/lib/football";
import { setSportsDbTransportForTests } from "../src/lib/sportsdb-client";
import {
  parseSportsDbMatchStats,
  groupFootballMatchStatistics,
  statisticHomeShare,
  loadSportsDbMatchStats,
  scoreboardStatistics,
} from "../src/lib/football-match-statistics";
const row = (strStat: string, intHome: string, intAway: string, idEvent = "101") => ({
  strStat,
  intHome,
  intAway,
  idEvent,
});

test("primary and additional sourced stats are grouped without mixing units", () => {
  const values = parseSportsDbMatchStats(
    {
      eventstats: [
        row("Ball Possession", "60%", "40%"),
        row("Total Shots", "10", "5"),
        row("Corner Kicks", "4", "2"),
        row("Yellow Cards", "1", "2"),
        row("Saves", "0", "0"),
        row("Fouls", "3", "4", "102"),
      ],
    },
    "101",
  );
  const groups = groupFootballMatchStatistics(values);
  assert.deepEqual(
    groups.primary.map((stat) => stat.key),
    ["possession", "shots"],
  );
  assert.deepEqual(
    groups.play.map((stat) => stat.key),
    ["corners"],
  );
  assert.deepEqual(
    groups.discipline.map((stat) => stat.key),
    ["yellow"],
  );
  assert.deepEqual(
    groups.goalkeeper.map((stat) => stat.key),
    ["saves"],
  );
  assert.equal(statisticHomeShare(groups.primary[0]), 60);
  assert.ok(Math.abs(statisticHomeShare(groups.primary[1])! - (2 / 3) * 100) < 0.001);
  assert.equal(statisticHomeShare(groups.goalkeeper[0]), null);
  assert.equal(groups.primary[1].unit, "");
});

test("conflicting duplicate provider rows are omitted, identical aliases may coalesce", () => {
  const values = parseSportsDbMatchStats(
    {
      eventstats: [
        row("Shots on Goal", "3", "2"),
        row("Shots on Target", "4", "2"),
        row("Shots on Goal", "3", "2"),
        row("Saves", "2", "1"),
        row("Goalkeeper Saves", "2", "1"),
      ],
    },
    "101",
  );
  assert.deepEqual(
    values.map((stat) => stat.key),
    ["saves"],
  );
  assert.deepEqual(
    scoreboardStatistics({
      finished: true,
      homeGoals: -1,
      awayGoals: 0,
      halfTime: { home: 0, away: -2 },
    }),
    [],
  );
});

test("abort rejects promptly even when mocked fetch never settles", async () => {
  const original = globalThis.fetch;
  setSportsDbTransportForTests(async (path, signal) => {
    const response = await fetch(nationalApiUrl(path), { signal });
    return response.ok ? response.json() : null;
  });
  globalThis.fetch = () => new Promise(() => {});
  try {
    const controller = new AbortController();
    const result = loadSportsDbMatchStats("101", controller.signal);
    controller.abort();
    await assert.rejects(result, /Stats cancelled/);
  } finally {
    setSportsDbTransportForTests();
    globalThis.fetch = original;
  }
});

test("malformed stats response does not masquerade as an empty successful result", async () => {
  const original = globalThis.fetch;
  setSportsDbTransportForTests(async (path, signal) => {
    const response = await fetch(nationalApiUrl(path), { signal });
    return response.ok ? response.json() : null;
  });
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "invalid" }));
  try {
    await assert.rejects(loadSportsDbMatchStats("101"), /Stats response invalid/);
  } finally {
    setSportsDbTransportForTests();
    globalThis.fetch = original;
  }
});
