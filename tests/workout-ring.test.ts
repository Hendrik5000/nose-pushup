import assert from "node:assert/strict";
import test from "node:test";
import { restClock, workoutRing } from "../src/lib/workout-ring";

const idle = { count: 0, goal: null, best: null, rest: null, restSeconds: 60, total: null };

test("The ring shows the goal of the set before the personal best", () => {
  assert.deepEqual(workoutRing({ ...idle, count: 3, goal: 12, best: 40 }), {
    share: 0.25,
    caption: "Noch 9 bis zum Satzziel",
    reached: false,
  });
  assert.equal(workoutRing({ ...idle, count: 12, goal: 12 }).reached, true);
  assert.equal(workoutRing({ ...idle, count: 15, goal: 12 }).share, 1);
});

test("A best is only beaten above it, and without a value nothing is claimed", () => {
  assert.equal(workoutRing({ ...idle, count: 39, best: 40 }).caption, "Noch 1 bis zum Bestwert");
  assert.deepEqual(workoutRing({ ...idle, count: 40, best: 40 }), {
    share: 1,
    caption: "Bestwert erreicht",
    reached: false,
  });
  assert.equal(workoutRing({ ...idle, count: 41, best: 40 }).reached, true);
  assert.deepEqual(workoutRing({ ...idle, count: 9, best: 0 }), {
    share: 0,
    caption: "",
    reached: false,
  });
});

test("The pause empties the ring and may be longer than planned", () => {
  assert.equal(workoutRing({ ...idle, rest: 15, goal: 12 }).share, 0.25);
  assert.equal(workoutRing({ ...idle, rest: 90 }).share, 1);
  assert.equal(workoutRing({ ...idle, rest: 0, restSeconds: 0 }).share, 0);
  assert.equal(workoutRing({ ...idle, total: 24 }).caption, "Plan geschafft");
  assert.equal(restClock(90), "1:30");
  assert.equal(restClock(5), "0:05");
});
