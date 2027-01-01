import assert from "node:assert/strict";
import test from "node:test";
import { motionTime } from "../src/lib/alo-motion.ts";

test("a motion time means the same however the build writes it", () => {
  for (const [written, ms] of [
    ["260ms", 260],
    [" .26s", 260],
    ["0.14s ", 140],
    ["0s", 0],
    ["", 0],
  ] as const)
    assert.ok(Math.abs(motionTime(written) - ms) < 0.001, written);
});
