import test from "node:test";
import assert from "node:assert/strict";
import { difference, muscleSessions, yearSummary } from "../src/lib/training-review";
const row = {
  id: "a",
  created_at: new Date(2024, 1, 29, 12).toISOString(),
  exercise_id: "pushup",
  count: 12,
};
const next = { ...row, id: "b", count: 10 };
test("compare distinct sessions of one known exercise only", () => {
  assert.equal(difference(row, next), -2);
  assert.equal(difference(row, row), null);
  assert.equal(difference(row, { ...next, exercise_id: "plank" }), null);
  assert.equal(
    difference({ ...row, exercise_id: "other" }, { ...next, exercise_id: "other" }),
    null,
  );
});
test("muscle attribution uses sessions and never guesses unknown exercises", () => {
  assert.deepEqual(
    muscleSessions([row, next, { ...row, exercise_id: "other" }, { ...row, count: 0 }]),
    [
      ["Brust", 2],
      ["Trizeps", 2],
      ["Schultern", 2],
    ],
  );
});
test("annual summary counts a leap day once and excludes future, previous year and invalid entries", () => {
  const summary = yearSummary(
    [
      row,
      next,
      ...["bad", "2023-12-10", "2024-06-02"].map((created_at) => ({ ...row, created_at })),
    ],
    new Date(2024, 4, 1),
  );
  assert.deepEqual(summary, {
    year: 2024,
    activeDays: 1,
    sessions: 2,
    months: [0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  });
});
