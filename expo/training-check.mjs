import assert from "node:assert/strict";
import * as workout from "./workout-session.ts";
import { dayPlan, secondsLeft, isRestDay, setSize, programText } from "./programs.ts";
import { FIGURES } from "./poses.ts";
import { readFileSync } from "node:fs";
let s = workout.createWorkoutSession(
  { sets: 2, reps: 5, restSeconds: 30, title: "Test" },
  100,
  "test",
);
s = workout.startWorkoutSet(s, 100);
for (let i = 0; i < 5; i++) s = workout.recordWorkoutRep(s);
s = workout.finishWorkoutSet(s, 5100);
assert.equal(s.phase, "rest");
assert.equal(s.restEndsAt, 35100);
assert.equal(workout.extendWorkoutRest(s, 30).restEndsAt, 65100);
assert.equal(secondsLeft(s.restEndsAt, 35105), 0);
s = workout.startWorkoutSet(s, 35100);
s = workout.recordWorkoutRep(s);
s = workout.pauseWorkout(s, 36100);
assert.equal(s.phase, "paused");
s = workout.startWorkoutSet(JSON.parse(JSON.stringify(s)), 136100);
s = workout.finishWorkoutSet(s, 137100);
assert.equal(s.phase, "completed");
assert.equal(workout.summarizeWorkout(s).actualDurationMs, 37000);
assert.equal(workout.summarizeWorkout(s).actualReps, 6);
assert.equal(workout.summarizeWorkout(workout.correctCompletedWorkoutSet(s, 1, 3)).actualReps, 8);
assert.equal(workout.validateWorkoutSearch({ sets: "20", reps: "99" }).reps, undefined);
assert.equal(workout.validateWorkoutSearch({ sets: "10", reps: "100" }).reps, 100);
assert.ok(isRestDay({ sets: 0 }));
assert.equal(dayPlan({ sets: 0 }), "Pause");
assert.equal(setSize({ exercise_id: "plank", reps: 15 }).unit, "Sekunden");
assert.ok(
  programText({ title: "Training", description: "Test" }, [
    { day_index: 1, sets: 0, focus: "Rest", note: "" },
  ]).includes("Ruhetag"),
);
for (const figure of Object.values(FIGURES)) {
  assert.ok(figure.seconds > 0);
  for (const pose of figure.poses) {
    assert.equal(pose.length, figure.poses[0].length);
    pose.forEach((s, i) => {
      const values = s.split(/[ ,]/).map(Number);
      assert.ok(values.every(Number.isFinite));
      assert.equal(values.length, figure.poses[0][i].split(/[ ,]/).length);
    });
  }
}
console.log(
  "Workout, timer, plans and " + Object.keys(FIGURES).length + " exercise figures passed",
);
