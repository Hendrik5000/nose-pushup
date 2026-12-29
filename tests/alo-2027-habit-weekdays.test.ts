import assert from "node:assert/strict";
import test from "node:test";
import {
  addHabit,
  emptyHabitStore,
  formatHabitLine,
  habitIsPlannedOn,
  habitWeekdaysOn,
  normalizeHabitStore,
  scheduledHabitStreak,
  setHabitWeekdays,
  toggleHabitDay,
  type HabitStore,
} from "../src/lib/habits.ts";
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);
function valid(value: HabitStore | string): HabitStore {
  assert.notEqual(typeof value, "string");
  if (typeof value === "string") throw Error(value);
  return value;
}
test("legacy daily habits retain historic checks and streaks", () => {
  let store = valid(addHabit(emptyHabitStore(), "Lesen", at(2026, 12, 1)));
  const habit = store.habits[0];
  store = toggleHabitDay(store, habit.id, "2026-11-29");
  store = toggleHabitDay(store, habit.id, "2026-11-30");
  store = toggleHabitDay(store, habit.id, "2026-12-01");
  assert.equal(formatHabitLine(habit, store, at(2026, 12, 1)), "Lesen: heute erledigt · Streak 3");
});
test("flexible schedules skip days off without inventing checkmarks", () => {
  const now = at(2026, 12, 28); // Monday
  let store = valid(addHabit(emptyHabitStore(), "Lesen", now, [1, 3, 5]));
  const habit = store.habits[0];
  assert.equal(habitIsPlannedOn(habit, "2026-12-28"), true);
  assert.equal(habitIsPlannedOn(habit, "2026-12-29"), false);
  store = toggleHabitDay(store, habit.id, "2026-12-28");
  const same = toggleHabitDay(store, habit.id, "2026-12-29");
  assert.equal(same, store);
  store = toggleHabitDay(store, habit.id, "2026-12-30");
  assert.equal(scheduledHabitStreak(habit, store.checks[habit.id], at(2026, 12, 31)), 2);
  assert.equal(formatHabitLine(habit, store, at(2026, 12, 31)), "Lesen: heute frei · Streak 2");
  assert.equal(scheduledHabitStreak(habit, store.checks[habit.id], at(2027, 1, 2)), 0);
});
test("changing a plan preserves older schedule, checks, and today", () => {
  const now = at(2026, 12, 28);
  let store = valid(addHabit(emptyHabitStore(), "Lernen", now, [1, 3, 5]));
  const id = store.habits[0].id;
  store = toggleHabitDay(store, id, "2026-12-28");
  const saved = valid(setHabitWeekdays(store, id, [2, 4], now));
  assert.deepEqual(saved.checks, store.checks);
  assert.deepEqual(habitWeekdaysOn(saved.habits[0], "2026-12-28"), [1, 3, 5]);
  assert.deepEqual(habitWeekdaysOn(saved.habits[0], "2026-12-29"), [2, 4]);
  const sameDay = valid(setHabitWeekdays(saved, id, [2, 4, 0], now));
  assert.equal(sameDay.habits[0].schedules?.length, 2);
  assert.deepEqual(normalizeHabitStore(JSON.parse(JSON.stringify(sameDay))), sameDay);
  assert.equal(typeof setHabitWeekdays(saved, id, [], now), "string");
});
