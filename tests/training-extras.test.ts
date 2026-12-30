import assert from "node:assert/strict";
import test from "node:test";
import { MIRA_MASCOTS } from "../src/lib/mira-mascot";
import { nextPet, PET_JOINS, petJoined, petMood, petStage } from "../src/lib/pet-life";
import {
  isRaceMarks,
  parseRaceRun,
  RACE_PARTS,
  raceClock,
  raceParts,
  raceSplits,
  raceSums,
} from "../src/lib/race";
import { liftNamed, strengthRank } from "../src/lib/strength-rank";
import { nextSet } from "../src/lib/training-tools";
import { weekBloom } from "../src/lib/week-bloom";

test("a race is eight runs and eight stations, timed one after the other", () => {
  for (const kind of ["gym", "home"] as const) {
    const parts = raceParts(kind);
    assert.equal(parts.length, RACE_PARTS);
    assert.equal(new Set(parts).size, 9);
    assert.equal(parts[0], parts[14]);
  }
  assert.deepEqual(raceSplits([100, 250, 300]), [100, 150, 50]);
  assert.deepEqual(raceSums([100, 250, 300]), { run: 150, station: 150 });
  assert.equal(raceClock(65_999), "1:05");
  assert.equal(raceClock(3_661_000), "1:01:01");
  assert.equal(isRaceMarks([5, 4]), false);
});

test("a running race survives closing, a broken or old one does not come back", () => {
  const run = { kind: "home", startedAt: 1_000, marks: [10] };
  assert.deepEqual(parseRaceRun(JSON.stringify(run), 5_000), run);
  assert.equal(parseRaceRun(JSON.stringify(run), 90_000_000), null);
  assert.equal(parseRaceRun(JSON.stringify({ ...run, kind: "x" }), 5_000), null);
  assert.equal(parseRaceRun("{", 5_000), null);
  assert.equal(parseRaceRun(null), null);
});

test("the rank follows one's own weight and says what the next one needs", () => {
  const rank = strengthRank("bench", 80, 80)!;
  assert.equal(rank.rank, "Gold");
  assert.equal(rank.next, 120);
  assert.equal(strengthRank("bench", 200, 80)!.next, null);
  assert.equal(strengthRank("bench", 20, 80)!.rank, "Start");
  assert.equal(strengthRank("bench", 80, 5), null);
  assert.equal(liftNamed(" kniebeuge ")?.id, "squat");
  assert.equal(liftNamed("Klimmzüge")?.id, "pullup");
  assert.equal(liftNamed("Bizepscurl"), undefined);
});

test("first more repetitions, then more weight", () => {
  assert.deepEqual(nextSet({ kg: 60, reps: 7 }, "build"), { kg: 60, reps: 8, why: "reps" });
  assert.deepEqual(nextSet({ kg: 60, reps: 10 }, "build"), { kg: 62.5, reps: 6, why: "weight" });
  assert.deepEqual(nextSet({ kg: 60, reps: 2 }, "build"), { kg: 57.5, reps: 6, why: "lighter" });
});

test("a petal without a single day stays closed", () => {
  const empty = { food: 0, training: 0, steps: [null], stepsGoal: 8000, sleep: [null], rest: 0 };
  assert.ok(weekBloom(empty).every(({ open }) => open === null));
  const week = weekBloom({
    ...empty,
    food: 7,
    training: 3,
    steps: [4000, null],
    sleep: [8],
    rest: 4,
  });
  assert.deepEqual(
    week.map(({ open }) => open),
    [1, 1, 0.5, 1, 1],
  );
});

test("a pet follows the training days and never scolds", () => {
  const streak = { days: 0, trainedToday: false, bridged: false, freezes: 0 };
  assert.equal(petMood(streak, false).id, "curious");
  assert.equal(petMood(streak, true).id, "sleepy");
  assert.equal(petMood({ ...streak, days: 3 }, true).id, "ready");
  assert.equal(petMood({ ...streak, days: 3, bridged: true }, true).id, "guarded");
  const proud = petMood({ ...streak, days: 3, trainedToday: true }, true);
  assert.equal(proud.emotion, "happy");
  for (const moods of [petMood(streak, true), petMood({ ...streak, days: 3, bridged: true }, true)])
    assert.notEqual(moods.emotion, "sad");
});

test("pets join with the trainings and nothing is taken away again", () => {
  assert.deepEqual(Object.keys(PET_JOINS).sort(), MIRA_MASCOTS.map(({ id }) => id).sort());
  for (const id of ["pixel", "orbit", "nova", "mochi", "koa"] as const) assert.ok(petJoined(id, 0));
  assert.equal(petJoined("drako", 99), false);
  assert.equal(petJoined("drako", 100), true);
  assert.deepEqual(nextPet(4), { id: "pip", missing: 1 });
  assert.equal(nextPet(100), null);
  let before = 0;
  for (let count = 0; count <= 120; count++) {
    const { level, way } = petStage(count);
    assert.ok(level >= before && way >= 0 && way <= 1);
    before = level;
  }
  assert.equal(before, 4);
});
