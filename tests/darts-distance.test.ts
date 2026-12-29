import test from "node:test";
import assert from "node:assert/strict";
import { distanceThrow, limitSight } from "../src/lib/darts-distance";
test("distance uses the existing 301 board and preserves aim", () => {
  assert.equal(distanceThrow({ x: 0, y: 0 }, 12).score, 50);
  assert.equal(distanceThrow({ x: 0, y: -0.61 }, 12).score, 60);
  assert.equal(distanceThrow({ x: 1.1, y: 0 }, 12).score, 0);
});
test("flight time controls drop and can be compensated", () => {
  const slow = distanceThrow({ x: 0.2, y: 0 }, 9),
    fast = distanceThrow({ x: 0.2, y: 0 }, 16);
  assert.ok(slow.seconds > fast.seconds && slow.y > 0 && fast.y < 0);
  assert.equal(slow.x, 0.2);
  assert.equal(slow.score, 0);
  assert.equal(distanceThrow({ x: 0, y: -slow.y }, 9).score, 50);
  assert.equal(limitSight(-10), -1.65);
  assert.equal(limitSight(10), 1.65);
});
