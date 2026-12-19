import assert from "node:assert/strict";
import { test } from "node:test";
import { getUsableViewportHeight } from "../src/lib/viewport-height";

test("screen height follows a usable keyboard viewport, and never collapses on a zero measurement", () => {
  assert.equal(getUsableViewportHeight(411.5, 800), 411.5);
  assert.equal(getUsableViewportHeight(0, 800), 800);
  assert.equal(getUsableViewportHeight(undefined, 800), 800);
  assert.equal(getUsableViewportHeight(NaN, 800), 800);
  assert.equal(getUsableViewportHeight(0, 0), null);
  assert.equal(getUsableViewportHeight(undefined, Infinity), null);
  assert.equal(getUsableViewportHeight(600, 0), 600);
});
