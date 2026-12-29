import assert from "node:assert/strict";
import test from "node:test";
import { SWIPE_IDLE, swipeDown, swipeMove } from "../src/lib/swipe-row.ts";

const both = { start: true, end: true };
const pull = (dx: number, dy = 0, sides = both) =>
  swipeMove(swipeDown(200, 200, 390), 200 + dx, 200 + dy, sides);

test("a clear sideways pull arms its side, a short one does nothing", () => {
  assert.equal(pull(40).armed, null);
  assert.equal(pull(40).pull, 30);
  assert.equal(pull(90).armed, "start");
  assert.equal(pull(-90).armed, "end");
  assert.ok(pull(-400).pull >= -130);
});

test("scrolling, the screen edge and a missing side leave the row alone", () => {
  assert.deepEqual(pull(30, 60), SWIPE_IDLE);
  assert.deepEqual(swipeDown(5, 200, 390), SWIPE_IDLE);
  assert.deepEqual(swipeDown(385, 200, 390), SWIPE_IDLE);
  assert.deepEqual(pull(-90, 0, { start: true, end: false }), SWIPE_IDLE);
});

test("pulling back disarms before letting go", () => {
  const armed = pull(120);
  assert.equal(armed.armed, "start");
  assert.equal(swipeMove(armed, 230, 200, both).armed, null);
  const other = swipeMove(armed, 100, 200, { start: true, end: false });
  assert.equal(other.pull, 0);
  assert.equal(other.armed, null);
});
