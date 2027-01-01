import assert from "node:assert/strict";
import { beginCounting, countWorkout, countingMode } from "./native-counting.js";
import {
  createWorkoutSession,
  startWorkoutSet,
  pauseWorkout,
  summarizeWorkout,
} from "./workout-session.ts";
import { readFileSync } from "node:fs";
const exercise = (id, detection_type, unit = "reps") => ({ id, detection_type, unit });
const push = exercise("pushup", "touch"),
  sit = exercise("situp", "touch"),
  plank = exercise("plank", "timer", "seconds"),
  squat = exercise("squat", "motion_vertical"),
  burpee = exercise("burpee", "combo");
function start(ex, sets = 1, reps = 2) {
  const session = createWorkoutSession({ sets, reps, restSeconds: 30, title: ex.id }, 0, "session");
  return beginCounting(startWorkoutSet(session, 0), countingMode(ex), 0);
}
assert.equal(countingMode({}), "manual");
assert.equal(countingMode(exercise("bad", "timer")), "manual");
for (const [ex, kind, delay] of [
  [push, "touch", 280],
  [sit, "touch", 350],
  [squat, "motion", 500],
  [burpee, "motion", 800],
]) {
  const initial = start(ex);
  assert.equal(countWorkout(initial, ex, "timer", 2000, 2000), initial);
  const one = countWorkout(initial, ex, ex === burpee ? "touch" : kind, 20, 20);
  assert.equal(one.currentReps, 1);
  assert.equal(countWorkout(one, ex, kind, delay + 19, delay + 19), one);
  const done = countWorkout(one, ex, kind, delay + 20, delay + 20);
  assert.equal(done.phase, "completed");
  assert.equal(summarizeWorkout(done).actualReps, 2);
  assert.equal(countWorkout(done, ex, kind, 4000, 4000), done);
  assert.equal(countWorkout({ ...initial, mode: "manual" }, ex, kind, 200, 200).currentReps, 0);
}
let s = start(plank, 2, 5);
assert.equal(countWorkout(s, plank, "touch", 3000, 3000), s);
assert.equal(countWorkout(s, plank, "timer", 999, 999), s);
s = countWorkout(s, plank, "timer", 2250, 2250);
assert.equal(s.currentReps, 2);
s = pauseWorkout(s, 2250);
assert.equal(countWorkout(s, plank, "timer", 18000, 18000), s);
s = beginCounting(startWorkoutSet(s, 18000), "timer", 18000);
assert.equal(countWorkout(s, plank, "timer", 18749, 18749), s);
s = countWorkout(s, plank, "timer", 18750, 18750);
assert.equal(s.currentReps, 3);
s = countWorkout(s, plank, "timer", 28000, 28000);
assert.equal(s.phase, "rest");
assert.deepEqual(s.setReps, [5]);
assert.equal(countWorkout(s, plank, "timer", 39000, 39000), s);
s = beginCounting(startWorkoutSet(s, 59000), "timer", 59000);
assert.equal(countWorkout(s, plank, "timer", 59999, 59999), s);
s = countWorkout(s, plank, "timer", 64000, 64000);
assert.equal(s.phase, "completed");
assert.deepEqual(s.setReps, [5, 5]);
assert.equal(summarizeWorkout(s).actualReps, 10);
assert.equal(readFileSync("exercises.ts", "utf8"), readFileSync("../src/lib/exercises.ts", "utf8"));
console.log(
  "Workout: touch intervals, simulated movement events, combo cooldown, monotonic timer, pause, rest, goal caps and manual fallback passed",
);
