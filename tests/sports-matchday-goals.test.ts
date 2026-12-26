import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeMatchdayGoals } from "../src/lib/football.ts";

const score = (
  homeGoals: number | null,
  awayGoals: number | null,
  finished = true,
  status = "FT",
) => ({
  homeGoals,
  awayGoals,
  finished,
  status,
});

test("zero is a confirmed score, not a missing value", () => {
  assert.deepEqual(summarizeMatchdayGoals([score(0, 0)], false), {
    goals: 0,
    scoredMatches: 1,
    startedMatches: 1,
    incomplete: false,
  });
});
test("no started or complete match never implies 0 goals", () => {
  assert.equal(summarizeMatchdayGoals([score(0, 0, false, "NS")], false).goals, null);
  const missing = summarizeMatchdayGoals([score(null, null)], false);
  assert.equal(missing.goals, null);
  assert.equal(missing.incomplete, true);
});
test("live and finished full scores count, missing sides do not", () => {
  assert.deepEqual(
    summarizeMatchdayGoals(
      [score(2, 1), score(0, 1, false, "2H"), score(1, null), score(5, 6, false, "NS")],
      false,
    ),
    {
      goals: 4,
      scoredMatches: 2,
      startedMatches: 3,
      incomplete: true,
    },
  );
});
test("cancelled and suspended matches stay out, invalid scores not silently replaced", () => {
  const value = summarizeMatchdayGoals(
    [
      score(5, 4, true, "Cancelled"),
      score(4, 3, false, "Suspended"),
      score(-1, 2),
      score(1.5, 2),
      score(Number.NaN, 0),
    ],
    false,
  );
  assert.equal(value.goals, null);
  assert.equal(value.startedMatches, 3);
  assert.equal(value.scoredMatches, 0);
});
test("partial source keeps coverage incomplete even with valid loaded scores", () => {
  const result = summarizeMatchdayGoals([score(1, 0)], true);
  assert.equal(result.goals, 1);
  assert.equal(result.incomplete, true);
});

test("Both overview and detail show the same verified count and coverage", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/routes/sports.tsx", "utf8");
  assert.match(source, /const goalsCount = goalsSummary.goals \?\? "–";/);
  assert.equal((source.match(/\{goalsCount\}/g) ?? []).length, 2);
  assert.match(source, /\{goalsSummary.scoredMatches\}\/\{goalsSummary.startedMatches\} mit Stand/);
  assert.match(source, /\{goalsCoverage\}/);
  assert.doesNotMatch(source, /matchdayLabel \|\| "Bundesliga"/);
});
