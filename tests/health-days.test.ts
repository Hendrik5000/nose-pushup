import assert from "node:assert/strict";
import { test } from "node:test";
import {
  healthDayText,
  healthGoal,
  healthSource,
  healthWeek,
  healthWeeksBack,
  type HealthDayEntry,
} from "../src/lib/health-days";

const entry = (day: string, more: Partial<HealthDayEntry> = {}): HealthDayEntry => ({
  day,
  steps: 0,
  active_kcal: 0,
  weight_kg: null,
  sleep_min: 0,
  source: "manual",
  ...more,
});

test("a week is always seven days in a row, and a day nobody recorded stays empty", () => {
  const entries = [entry("2026-12-30"), entry("2026-12-28"), entry("2026-12-23")];
  const now = healthWeek(entries, "2026-12-30", 0);
  assert.deepEqual(
    now.map(({ day }) => day.slice(8)),
    ["24", "25", "26", "27", "28", "29", "30"],
  );
  assert.equal(now[6].entry, entries[0]);
  assert.equal(now[5].entry, null);
  // The week before ends where this one begins, also across the change of the clocks.
  assert.equal(healthWeek(entries, "2026-12-30", 1)[6].entry, entries[2]);
  assert.equal(healthWeek([], "2026-03-30", 0)[0].day, "2026-03-24");
});

test("one can go back exactly as far as there is something", () => {
  assert.equal(healthWeeksBack([], "2026-12-30"), 0);
  assert.equal(healthWeeksBack([entry("2026-12-24")], "2026-12-30"), 0);
  assert.equal(healthWeeksBack([entry("2026-12-23"), entry("2026-12-30")], "2026-12-30"), 1);
});

test("what nobody measured is left out, never shown as zero", () => {
  const day = entry("2026-12-30", { steps: 4200, sleep_min: 375, weight_kg: 74.5 });
  assert.equal(healthDayText(day), "4.200 Schritte · 6,3 h Schlaf · 74,5 kg");
  assert.equal(healthDayText(day, "steps"), "6,3 h Schlaf · 74,5 kg");
  assert.equal(healthDayText(entry("2026-12-30")), "");
});

test("only steps and sleep have a goal, and a day written by hand names no source", () => {
  assert.equal(healthGoal("steps", 9000), 9000);
  assert.equal(healthGoal("sleep", 9000), 8);
  assert.equal(healthGoal("energy", 9000), null);
  assert.equal(healthSource("manual"), null);
  assert.equal(healthSource("health_connect"), "Health Connect");
  assert.equal(healthSource("watch_ble"), "Uhr");
});
