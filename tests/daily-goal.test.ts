import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cachedRead, forgetCachedReads, onForgottenReads } from "../src/lib/cached-read.ts";
import { parseDailyGoal, stepDailyGoal } from "../src/lib/daily-goal.ts";
import { countTrainingDayReps, getTrainingDayBounds } from "../src/lib/training-dates.ts";

test("a daily goal is a whole number from 5 to 500", () => {
  assert.equal(parseDailyGoal(" 40 "), 40);
  assert.equal(parseDailyGoal("5"), 5);
  assert.equal(parseDailyGoal("500"), 500);
  for (const wrong of ["", "4", "501", "12,5", "-20", "1e2", "vierzig"])
    assert.equal(parseDailyGoal(wrong), null, wrong);
});

test("the buttons go to round numbers and stop at the ends", () => {
  assert.equal(stepDailyGoal(40, 1), 45);
  assert.equal(stepDailyGoal(42, 1), 45);
  assert.equal(stepDailyGoal(42, -1), 40);
  assert.equal(stepDailyGoal(5, -1), 5);
  assert.equal(stepDailyGoal(500, 1), 500);
});

test("only trainings of the local day count, and broken counts do not", () => {
  const now = new Date(2026, 11, 30, 0, 20);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  const records = [
    { count: 12, created_at: at(30, 0) },
    { count: 20, created_at: at(29, 23) },
    { count: null, created_at: at(30, 0) },
    { count: -4, created_at: at(30, 0) },
    { count: 9, created_at: null },
  ];
  assert.equal(countTrainingDayReps(records, now), 12);
  const { startInclusive, endExclusive } = getTrainingDayBounds(now);
  assert.equal(startInclusive, new Date(2026, 11, 30).toISOString());
  assert.equal(endExclusive, new Date(2026, 11, 31).toISOString());
});

test("a changed profile is read anew, other stored values stay", async () => {
  let reads = 0;
  const read = (key: string) => cachedRead(key, 60_000, async () => ++reads);
  assert.equal(await read("alo-home-profile:a"), 1);
  assert.equal(await read("alo-home-daily:a"), 2);
  forgetCachedReads("alo-home-profile:a");
  assert.equal(await read("alo-home-profile:a"), 3);
  assert.equal(await read("alo-home-daily:a"), 2);
});

test("an answer from before the change is not stored, and open screens hear of the change", async () => {
  let answer = (_value: number) => {};
  const early = cachedRead(
    "alo-home-profile:b",
    60_000,
    () => new Promise<number>((r) => (answer = r)),
  );
  let heard = 0;
  const stop = onForgottenReads(() => heard++);
  forgetCachedReads("alo-home-");
  answer(40);
  assert.equal(await early, 40);
  assert.equal(await cachedRead("alo-home-profile:b", 60_000, async () => 45), 45);
  assert.equal(heard, 1);
  stop();
  forgetCachedReads("alo-home-");
  assert.equal(heard, 1);
});

test("start page and reminder load the shared entries through the same functions", () => {
  for (const file of ["src/hooks/useHomeDayData.ts", "src/hooks/useNotifications.ts"]) {
    const source = readFileSync(file, "utf8");
    assert.match(
      source,
      /alo-home-profile:[^,]*, HOME_DATA_CACHE_TTL_MS, \(\) =>\s*loadHomeProfile\(/,
    );
    assert.match(
      source,
      /alo-home-daily:[^,]*, HOME_DATA_CACHE_TTL_MS, \(\) =>\s*loadTodayPushups\(/,
    );
    assert.doesNotMatch(source, /daily_stats/);
  }
});
