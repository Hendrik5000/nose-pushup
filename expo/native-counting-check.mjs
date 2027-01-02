import assert from "node:assert/strict";
import { beginCounting, countWorkout, countingMode } from "./native-counting.js";
import {
  createWorkoutSession,
  startWorkoutSet,
  finishWorkoutSet,
  correctCompletedWorkoutSet,
  pauseWorkout,
  summarizeWorkout,
} from "./workout-session.ts";
import { readFileSync } from "node:fs";
import {
  beginNativeWorkoutInterval,
  trackNativeWorkoutInterval,
  restoreNativeWorkoutInterval,
  nativeWorkoutWindow,
} from "./native-workout-interval.js";
import { workoutHealthPayload, exportWorkoutHealth } from "./native-workout-health.js";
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

const wall = Date.UTC(2027, 0, 2, 10, 0);
const plan = { sets: 2, reps: 2, restSeconds: 30, title: "Test" };
const initial = startWorkoutSet(createWorkoutSession(plan, wall, "native-session"), wall);
let timed = beginNativeWorkoutInterval(initial, wall);
assert.equal(timed.nativeInterval.startMs, wall);
assert.equal(nativeWorkoutWindow(timed, wall + 1000), null);
timed = trackNativeWorkoutInterval(
  timed,
  finishWorkoutSet({ ...timed, currentReps: 2 }, wall + 1000),
  wall + 1000,
);
assert.equal(timed.phase, "rest");
assert.equal(timed.nativeInterval.startMs, wall);
timed = trackNativeWorkoutInterval(timed, pauseWorkout(timed, wall + 2000), wall + 2000);
const packed = JSON.parse(JSON.stringify(timed));
timed = restoreNativeWorkoutInterval(packed, wall + 2100, wall + 20000);
timed = trackNativeWorkoutInterval(timed, startWorkoutSet(timed, wall + 20000), wall + 20000);
timed = trackNativeWorkoutInterval(
  timed,
  finishWorkoutSet({ ...timed, currentReps: 2 }, wall + 23000),
  wall + 23000,
);
assert.deepEqual(nativeWorkoutWindow(timed, wall + 24000), {
  startMs: wall,
  endMs: wall + 23000,
});
assert(summarizeWorkout(timed, wall + 24000).actualDurationMs < 23000);
assert.deepEqual(
  nativeWorkoutWindow(correctCompletedWorkoutSet(timed, 1, 3), wall + 24000),
  nativeWorkoutWindow(timed, wall + 24000),
  "editing completed repetitions never changes the real time window",
);
assert.equal(nativeWorkoutWindow(timed, wall + 22999), null, "future end rejected");
assert.equal(nativeWorkoutWindow({ ...timed, nativeInterval: null }, wall + 24000), null);
assert.equal(
  nativeWorkoutWindow(
    restoreNativeWorkoutInterval(timed, wall + 22000, wall + 24000),
    wall + 24000,
  ),
  null,
  "restored end cannot postdate the draft write",
);
const stale = trackNativeWorkoutInterval(timed, { ...timed, id: "another" }, wall + 24000);
assert.equal(nativeWorkoutWindow(stale, wall + 24000), null);
const old = startWorkoutSet(createWorkoutSession({ ...plan, sets: 1 }, wall, "old"), wall);
const oldDone = trackNativeWorkoutInterval(
  old,
  finishWorkoutSet({ ...old, currentReps: 2 }, wall + 2000),
  wall + 2000,
);
assert.equal(nativeWorkoutWindow(oldDone, wall + 2500), null, "old draft never backfills times");
const autoStart = beginCounting(
  beginNativeWorkoutInterval(
    startWorkoutSet(createWorkoutSession({ ...plan, sets: 1 }, wall, "auto"), wall),
    wall,
  ),
  "touch",
  0,
);
const autoOne = trackNativeWorkoutInterval(
  autoStart,
  countWorkout(autoStart, push, "touch", 1, wall + 1),
  wall + 1,
);
const autoDone = trackNativeWorkoutInterval(
  autoOne,
  countWorkout(autoOne, push, "touch", 500, wall + 500),
  wall + 500,
);
assert.deepEqual(nativeWorkoutWindow(autoDone, wall + 1000), {
  startMs: wall,
  endMs: wall + 500,
});
const initialTimed = beginNativeWorkoutInterval(initial, wall);
for (const bad of [wall - 1, wall + 86400001, NaN]) {
  const dropped = trackNativeWorkoutInterval(initialTimed, { ...initialTimed }, bad);
  assert.equal(dropped.nativeInterval, null);
}
assert.equal(
  restoreNativeWorkoutInterval(initialTimed, wall, wall + 86400001).nativeInterval,
  null,
);
console.log(
  "Native workout: actual wall start/end, manual and automatic completion, pause/restore, old draft and clock guards passed",
);

const exportWall = Date.now() - 15000;
const exportId = "97a531bf-7711-4c7a-9bfe-09f5bfc9e850";
const expStart = beginNativeWorkoutInterval(
  startWorkoutSet(createWorkoutSession({ ...plan, sets: 1 }, exportWall, exportId), exportWall),
  exportWall,
);
const expDone = trackNativeWorkoutInterval(
  expStart,
  finishWorkoutSet({ ...expStart, currentReps: 2 }, exportWall + 5000),
  exportWall + 5000,
);
const payload = workoutHealthPayload(expDone);
assert.deepEqual(payload, {
  id: exportId,
  startMs: exportWall,
  endMs: exportWall + 5000,
  startOffset: -new Date(exportWall).getTimezoneOffset(),
  endOffset: -new Date(exportWall + 5000).getTimezoneOffset(),
});
assert.equal(workoutHealthPayload(expStart), null);
assert.equal(workoutHealthPayload({ ...expDone, nativeInterval: null }), null);
const legacy = { ...expDone, nativeInterval: { ...expDone.nativeInterval, version: 1 } };
assert(nativeWorkoutWindow(legacy));
assert.equal(workoutHealthPayload(legacy), null);
assert.equal(workoutHealthPayload({ ...expDone, setReps: [0] }), null);
assert.equal(workoutHealthPayload({ ...expDone, setReps: [1001] }), null);
assert.equal(workoutHealthPayload({ ...expDone, id: "another" }), null);
assert.equal(workoutHealthPayload(expDone, exportWall + 1), null);
let writes = [];
let current = true;
const adapter = {
  payload,
  owner: "owner-a",
  current: () => current,
  identity: async () => "owner-a",
  request: async () => true,
  ready: async () => true,
  write: async (value) => {
    writes.push(value);
    return true;
  },
};
assert.equal(await exportWorkoutHealth({ ...adapter, request: async () => false }), "denied");
assert.equal(await exportWorkoutHealth({ ...adapter, ready: async () => false }), "denied");
assert.equal(await exportWorkoutHealth({ ...adapter, identity: async () => "owner-b" }), "stale");
let identity = 0;
assert.equal(
  await exportWorkoutHealth({
    ...adapter,
    identity: async () => (++identity === 1 ? "owner-a" : "owner-b"),
  }),
  "stale",
);
assert.equal(
  await exportWorkoutHealth({
    ...adapter,
    request: async () => {
      current = false;
      return true;
    },
  }),
  "stale",
);
current = true;
assert.equal(
  await exportWorkoutHealth({ ...adapter, payload: { ...payload, account: "owner-a" } }),
  "stale",
);
assert.equal(
  await exportWorkoutHealth({ ...adapter, payload: { ...payload, endMs: Date.now() + 100000 } }),
  "stale",
);
assert.deepEqual(writes, []);
assert.equal(await exportWorkoutHealth({ ...adapter, write: async () => false }), "failed");
assert.equal(await exportWorkoutHealth(adapter), "saved");
assert.equal(await exportWorkoutHealth(adapter), "saved");
assert.deepEqual(writes, [payload, payload], "retry uses identical real window and record ID");
console.log(
  "Health Connect export: actual offsets, legacy window rejection, consent adapter, owner change, permissions and immutable retry payload passed",
);
