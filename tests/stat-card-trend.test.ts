import assert from "node:assert/strict";
import test from "node:test";
import { trendSegments } from "../src/lib/stat-card-trend.ts";

test("insufficient or missing measurements never fabricate a trend", () => {
  assert.deepEqual(trendSegments([null, 4, null]), []);
  assert.deepEqual(trendSegments([1, null, 2]), []);
  assert.deepEqual(trendSegments([NaN, Infinity, null]), []);
});
test("zero is genuine data and a gap is never connected", () => {
  assert.deepEqual(trendSegments([0, 4, null, 2, 4]), [
    "2.00,26.00 25.00,2.00",
    "71.00,14.00 94.00,2.00",
  ]);
  assert.deepEqual(trendSegments([0, 0]), ["2.00,14.00 94.00,14.00"]);
});
