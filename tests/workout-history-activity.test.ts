import assert from "node:assert/strict";
import test from "node:test";
import {
  summarizeWorkoutActivityByDay,
  workoutActivityUnit,
  type HistoryWorkout,
} from "../src/lib/workout-history.ts";

const workout = (
  id: string,
  exercise_id: string,
  count: number,
  created_at = "2026-05-02T12:00:00",
): HistoryWorkout => ({ id, exercise_id, count, created_at });

test("specific exercises aggregate only their own values in the correct unit", () => {
  const rows = [
    workout("pushup-1", "pushup", 12),
    workout("pushup-2", "pushup", 8),
    workout("plank-1", "plank", 45),
    workout("unknown-1", "cali_new_move", 3),
  ];
  assert.equal(workoutActivityUnit("pushup"), "reps");
  assert.equal(workoutActivityUnit("plank"), "seconds");
  assert.deepEqual([...summarizeWorkoutActivityByDay(rows, "pushup")], [["2026-05-02", 20]]);
  assert.deepEqual([...summarizeWorkoutActivityByDay(rows, "plank")], [["2026-05-02", 45]]);
});

test("mixed or unknown units count sessions rather than unlike measurements", () => {
  const rows = [
    workout("pushup", "pushup", 100),
    workout("plank", "plank", 90),
    workout("unknown", "cali_new_move", 2),
  ];
  assert.equal(workoutActivityUnit("all"), "sessions");
  assert.equal(workoutActivityUnit("cali_new_move"), "sessions");
  assert.deepEqual([...summarizeWorkoutActivityByDay(rows, "all")], [["2026-05-02", 3]]);
  assert.deepEqual([...summarizeWorkoutActivityByDay(rows, "cali_new_move")], [["2026-05-02", 1]]);
});

test("activity aggregation excludes malformed rows and keeps separate local calendar days", () => {
  const rows = [
    workout("valid-a", "pushup", 10),
    workout("valid-b", "pushup", 5, "2026-05-03T12:00:00"),
    { ...workout("bad-date", "pushup", 99), created_at: "not-a-date" },
    workout("bad-negative", "pushup", -1),
    workout("bad-nan", "pushup", Number.NaN),
    { ...workout("", "pushup", 7) },
    { ...workout("bad-exercise", "pushup", 7), exercise_id: "" },
    null as unknown as HistoryWorkout,
  ];
  assert.deepEqual(
    [...summarizeWorkoutActivityByDay(rows, "pushup")],
    [
      ["2026-05-02", 10],
      ["2026-05-03", 5],
    ],
  );
});
