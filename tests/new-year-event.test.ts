import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NEW_YEAR_START,
  NEW_YEAR_MIDNIGHT,
  NEW_YEAR_END,
  newYearEvent,
} from "../src/lib/new-year-event";

test("Silvester follows Berlin midnight and automatically ends", () => {
  assert.equal(NEW_YEAR_MIDNIGHT, Date.parse("2026-12-31T23:00:00Z"));
  assert.equal(newYearEvent(NEW_YEAR_START - 1), null);
  assert.deepEqual(newYearEvent(NEW_YEAR_START), { phase: "countdown", countdown: "15:00" });
  assert.deepEqual(newYearEvent(NEW_YEAR_MIDNIGHT - 10000), {
    phase: "countdown",
    countdown: "00:10",
  });
  assert.deepEqual(newYearEvent(NEW_YEAR_MIDNIGHT - 1), {
    phase: "countdown",
    countdown: "00:01",
  });
  assert.deepEqual(newYearEvent(NEW_YEAR_MIDNIGHT), { phase: "new-year", countdown: "2027" });
  assert.deepEqual(newYearEvent(NEW_YEAR_END - 1), { phase: "new-year", countdown: "2027" });
  assert.equal(newYearEvent(NEW_YEAR_END), null);
  assert.equal(newYearEvent(NaN), null);
});
