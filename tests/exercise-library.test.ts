import assert from "node:assert/strict";
import test from "node:test";
import { CALI_PATHS } from "../src/lib/calisthenics";
import { amount, daysAgo, findSkills, lastSets, pathProgress } from "../src/lib/exercise-library";

test("the last set of each exercise is the newest one, whatever the order", () => {
  const set = (exercise_id: string, count: number, created_at: string) => ({
    exercise_id,
    count,
    created_at,
  });
  const last = lastSets([
    set("pushup", 10, "2026-12-01T10:00:00Z"),
    set("plank", 60, "2026-12-02T10:00:00Z"),
    set("pushup", 14, "2026-12-03T10:00:00Z"),
    set("pushup", 12, "2026-12-02T10:00:00Z"),
  ]);
  assert.equal(last.pushup.count, 14);
  assert.equal(last.plank.count, 60);
  assert.equal(last.squat, undefined);
});

test("days are counted by the calendar", () => {
  const now = new Date(2026, 11, 29, 0, 30);
  const at = (...date: [number, number, number, number]) => new Date(...date).toISOString();
  assert.equal(daysAgo(at(2026, 11, 29, 0), now), "heute");
  assert.equal(daysAgo(at(2026, 11, 28, 23), now), "gestern");
  assert.equal(daysAgo(at(2026, 11, 24, 12), now), "vor 5 Tagen");
  assert.equal(daysAgo(at(2026, 11, 8, 12), now), "vor 3 Wochen");
  assert.equal(daysAgo(at(2026, 8, 20, 12), now), "vor 3 Monaten");
  // A clock that runs ahead must not say "vor -1 Tagen".
  assert.equal(daysAgo(at(2026, 11, 30, 12), now), "heute");
});

test("amounts read like a clock from one minute on", () => {
  assert.equal(amount(42, "reps"), "42");
  assert.equal(amount(45, "seconds"), "45 s");
  assert.equal(amount(140, "seconds"), "2:20 min");
  assert.equal(amount(605, "seconds"), "10:05 min");
});

test("a path claims nothing while the bests are unknown", () => {
  for (const path of pathProgress(null)) {
    assert.equal(path.mastered, null);
    assert.equal(path.next, null);
    assert.ok(path.steps.every((step) => step.status === null));
  }
  const [first] = CALI_PATHS[0].skills;
  const [planche] = pathProgress({ [first.id]: first.mastery_threshold });
  assert.equal(planche.mastered, 1);
  assert.equal(planche.next, CALI_PATHS[0].skills[1].name);
  assert.equal(pathProgress({})[0].next, first.name);
});

test("the search also finds skills with their path and step", () => {
  assert.deepEqual(findSkills("  "), []);
  const found = findSkills("wall handstand");
  assert.ok(found.length > 0);
  assert.equal(found[0].pathId, "handstand");
  assert.equal(found[0].step, 1);
});
