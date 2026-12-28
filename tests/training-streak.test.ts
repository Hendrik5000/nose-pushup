import assert from "node:assert/strict";
import { test } from "node:test";
import { liveStreak } from "../src/lib/training-streak.ts";

// Wednesday, 30 December 2026; its week starts on Monday the 28th.
const now = new Date("2026-12-30T10:00:00Z");
const profile = (last_workout_date: string | null, more = {}) => ({
  current_streak: 12,
  last_workout_date,
  streak_freezes: 0,
  streak_freeze_week: null,
  ...more,
});

test("a streak runs on after a training today or yesterday", () => {
  assert.deepEqual(liveStreak(profile("2026-12-30"), now), {
    days: 12,
    trainedToday: true,
    bridged: false,
    freezes: 0,
  });
  const yesterday = liveStreak(profile("2026-12-29"), now);
  assert.equal(yesterday.days, 12);
  assert.equal(yesterday.trainedToday, false);
});

test("the stored number is not shown any more once a day is missing", () => {
  assert.equal(liveStreak(profile("2026-12-28"), now).days, 0);
  assert.equal(liveStreak(profile("2026-11-02", { streak_freezes: 3 }), now).days, 0);
  assert.equal(liveStreak(profile(null), now).days, 0);
  assert.equal(liveStreak(null, now).days, 0);
});

test("one protection per week bridges exactly one missed day", () => {
  const left = { streak_freezes: 1 };
  assert.deepEqual(liveStreak(profile("2026-12-28", left), now), {
    days: 12,
    trainedToday: false,
    bridged: true,
    freezes: 1,
  });
  assert.equal(
    liveStreak(profile("2026-12-28", { ...left, streak_freeze_week: "2026-12-28" }), now).days,
    0,
    "already used this week",
  );
  assert.equal(
    liveStreak(profile("2026-12-28", { ...left, streak_freeze_week: "2026-12-21" }), now).days,
    12,
    "used last week",
  );
  assert.equal(liveStreak(profile("2026-12-27", left), now).days, 0, "two missed days");
});

test("days change at midnight UTC, like in the database", () => {
  const saved = profile("2026-12-29");
  assert.equal(liveStreak(saved, new Date("2026-12-30T23:59:00Z")).days, 12);
  assert.equal(liveStreak(saved, new Date("2026-12-31T00:01:00Z")).days, 0);
});
