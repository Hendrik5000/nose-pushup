import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  recentWorkoutExerciseFilter,
  recentWorkoutExerciseOptions,
} from "../src/lib/recent-workout-filter.ts";

const rows = [
  { id: "1", name: "Plank", count: 60 },
  { id: "2", name: "Liegestütze", count: 10 },
  { id: "3", name: "Plank", count: 20 },
  { id: "4", name: "Training", count: 5 },
];
const name = (row: (typeof rows)[number]) => row.name;
test("exercise counts are loaded session counts, not mixed exercise totals", () => {
  assert.deepEqual(recentWorkoutExerciseOptions(rows, name), [
    { name: "Plank", sessions: 2 },
    { name: "Liegestütze", sessions: 1 },
    { name: "Training", sessions: 1 },
  ]);
});
test("filter selects all exact matching rows in original history order", () => {
  assert.deepEqual(
    recentWorkoutExerciseFilter(rows, "Plank", name).map((r) => r.id),
    ["1", "3"],
  );
  assert.deepEqual(recentWorkoutExerciseFilter(rows, "", name), rows);
});
test("deleted or missing selection is empty, never silently replaced with all", () => {
  assert.deepEqual(recentWorkoutExerciseFilter(rows.slice(1, 2), "Plank", name), []);
  assert.deepEqual(recentWorkoutExerciseOptions([], name), []);
});
test("actual settings scope resets filters and retains private loaded query", () => {
  const source = readFileSync("src/routes/_authenticated/profile-page-impl.tsx", "utf8");
  assert.ok(
    source.includes('setWorkoutSearch("");\n    setWorkoutExercise("");\n    setWorkouts([]);'),
  );
  assert.ok(
    source.includes("recentWorkoutExerciseFilter(workouts, props.workoutExercise, exerciseName)"),
  );
  assert.ok(source.includes('.eq("user_id", auth.user.id)'));
  assert.ok(source.includes("Filter zurücksetzen"));
});
