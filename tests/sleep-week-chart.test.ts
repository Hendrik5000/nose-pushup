import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMarkdownExport } from "../src/lib/alo-markdown-export";
import {
  buildSleepWeek,
  buildWeeklyReview,
  clearSleepQuality,
  formatSleepEntryLine,
  recordedSleepHours,
  setSleepLogEntry,
  sleepChartScale,
} from "../src/lib/sleep-log";

test("quality-only entries never fabricate zero hours or influence duration averages", () => {
  const now = new Date(2026, 11, 22, 12);
  const qualityOnly = setSleepLogEntry({}, "2026-12-22", null, 4);
  assert.equal(qualityOnly["2026-12-22"].hours, null);
  assert.equal(formatSleepEntryLine(qualityOnly["2026-12-22"]), "Schlafqualität: Gut");
  const sum = buildWeeklyReview(qualityOnly, {}, {}, now);
  assert.equal(sum.sleepDays, 0);
  assert.equal(sum.sleepAverage, null);
  assert.equal(sum.missingDays, 6);
  assert.equal(buildSleepWeek(qualityOnly, now).at(-1)?.hours, null);
});

test("explicit zero, missing and measured hours remain distinct across calendar boundaries", () => {
  const now = new Date(2027, 0, 3, 10);
  let entries = setSleepLogEntry({}, "2026-12-29", 7.5, 4);
  entries = setSleepLogEntry(entries, "2027-01-02", 0, null);
  const days = buildSleepWeek(entries, now);
  assert.equal(days.length, 7);
  assert.equal(days[0].date, "2026-12-28");
  assert.equal(days.at(-1)?.date, "2027-01-03");
  assert.equal(days[1].hours, 7.5);
  assert.equal(days.at(-2)?.hours, 0);
  assert.equal(days.at(-1)?.hours, null);
  assert.equal(sleepChartScale(days), 8);
  assert.equal(buildWeeklyReview(entries, {}, {}, now).sleepDays, 2);
});

test("invalid stored hours are not plotted and scale covers actual measured duration", () => {
  assert.equal(recordedSleepHours({ date: "x", hours: NaN, quality: null }), null);
  assert.equal(recordedSleepHours({ date: "x", hours: -4, quality: null }), null);
  assert.equal(recordedSleepHours({ date: "x", hours: 30, quality: null }), null);
  assert.equal(sleepChartScale([{ hours: null }, { hours: 13 }]), 16);
});

test("clearing a quality rating preserves explicit duration and removes a quality-only entry", () => {
  const date = "2026-12-22";
  const duration = setSleepLogEntry({}, date, 0, 3);
  assert.deepEqual(clearSleepQuality(duration, date)[date], { date, hours: 0, quality: null });
  const qualityOnly = setSleepLogEntry({}, date, null, 3);
  assert.equal(clearSleepQuality(qualityOnly, date)[date], undefined);
});

test("local export distinguishes a missing duration from explicit zero", () => {
  let sleepLog = setSleepLogEntry({}, "2026-12-21", null, 4);
  sleepLog = setSleepLogEntry(sleepLog, "2026-12-22", 0, null);
  const output = buildMarkdownExport({
    notes: [],
    habits: { habits: [], checks: {} },
    sleepLog,
    repTests: [],
    now: new Date(2026, 11, 22),
  });
  assert.match(output, /2026-12-21\*\*: Keine Dauer eingetragen \(Gut\)/);
  assert.match(output, /2026-12-22\*\*: 0 h/);
  assert.doesNotMatch(output, /null h/);
});
