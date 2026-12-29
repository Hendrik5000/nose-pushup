import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { remainingTodayAppointments, todayTrainingGoal } from "../src/lib/alo-today-overview.ts";
test("appointments are real entries from today's weekly template, not past or tomorrow", () => {
  const now = new Date(2026, 11, 28, 12, 30); // Monday
  const entry = (id: string, day: number, start: string, end: string) => ({
    id,
    day,
    start,
    end,
    title: id,
    room: "",
  });
  const entries = [
    entry("past", 0, "09:00", "10:00"),
    entry("next", 0, "14:00", "15:00"),
    entry("current", 0, "12:00", "13:00"),
    entry("tomorrow", 1, "14:00", "15:00"),
  ];
  assert.deepEqual(
    remainingTodayAppointments(entries, now).map((x) => x.id),
    ["current", "next"],
  );
  assert.deepEqual(remainingTodayAppointments(entries, new Date(NaN)), []);
});
test("training target is honest on missing or invalid values", () => {
  assert.equal(todayTrainingGoal(null, 20), null);
  assert.equal(todayTrainingGoal(5, 0), null);
  assert.equal(todayTrainingGoal(-1, 20), null);
  assert.deepEqual(todayTrainingGoal(0, 20), { reps: 0, goal: 20, percent: 0 });
  assert.deepEqual(todayTrainingGoal(22, 20), { reps: 22, goal: 20, percent: 100 });
});
test("today overview combines task source, recurring timetable and real training goal with account guard", () => {
  const card = readFileSync(
    new URL("../src/components/alo/TodayOverviewCard.tsx", import.meta.url),
    "utf8",
  );
  const workspace = readFileSync(
    new URL("../src/components/alo/AloWorkspace.tsx", import.meta.url),
    "utf8",
  );
  assert.match(workspace, /<TodayOverviewCard/);
  assert.match(card, /readTimetable\(window.localStorage, userId\)/);
  assert.match(card, /useHomeDayData\(userId\)/);
  assert.match(card, /getAloOwnerEpoch\(\) !== epoch/);
  assert.match(card, /Aufgaben im Arbeitsbereich/);
});
