import assert from "node:assert/strict";
import test from "node:test";
import { buildSleepRecoveryOverview } from "../src/lib/sleep-recovery-overview.ts";
import type { LogStore } from "../src/lib/sleep-log.ts";

const now = new Date(2026, 11, 28, 12);
test("missing duration and ratings are not zeros or invented measurements", () => {
  const empty = buildSleepRecoveryOverview({}, now);
  assert.equal(empty.days.length, 7);
  assert.equal(empty.averageHours, null);
  assert.equal(empty.averageQuality, null);
  assert.equal(empty.durationCount, 0);
  assert.equal(empty.qualityCount, 0);
});

test("averages use own sample sets, preserve deliberate zero, exclude old and invalid values", () => {
  const store = {
    "2026-12-28": { date: "2026-12-28", hours: 0, quality: null },
    "2026-12-27": { date: "2026-12-27", hours: 8.5, quality: 4 },
    "2026-12-26": { date: "2026-12-26", hours: null, quality: 2 },
    "2026-12-25": { date: "2026-12-25", hours: 50, quality: 10 },
    "2026-12-21": { date: "2026-12-21", hours: 9, quality: 5 },
  } as LogStore;
  const overview = buildSleepRecoveryOverview(store, now);
  assert.equal(overview.durationCount, 2);
  assert.equal(overview.qualityCount, 2);
  assert.equal(overview.averageHours, 4.3);
  assert.equal(overview.averageQuality, 3);
  assert.equal(overview.today.hours, 0);
  assert.equal(overview.today.quality, null);
});
