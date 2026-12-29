import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVerifiedSeasonPass, passMilestones } from "../src/lib/verified-season-pass.ts";
test("no reward from historic points, wrong account or malformed result", () => {
  for (const row of [
    null,
    { owner: "b", seasonId: "s", verifiedEvents: 30 },
    { owner: "a", seasonId: "old", verifiedEvents: 30 },
    { owner: "a", seasonId: "s", points: 5000 },
    { owner: "a", seasonId: "s", verifiedEvents: -1 },
    { owner: "a", seasonId: "s", verifiedEvents: 1.5 },
  ]) {
    assert.equal(parseVerifiedSeasonPass(row, "a", "s"), null);
  }
  const empty = parseVerifiedSeasonPass(
    { owner: "a", seasonId: "s", verifiedEvents: 0 },
    "a",
    "s",
  )!;
  assert.equal(passMilestones(empty).filter((m) => m.unlocked).length, 0);
  const confirmed = parseVerifiedSeasonPass(
    { owner: "a", seasonId: "s", verifiedEvents: 7 },
    "a",
    "s",
  )!;
  assert.deepEqual(
    passMilestones(confirmed)
      .filter((m) => m.unlocked)
      .map((m) => m.count),
    [1, 3, 7],
  );
});
