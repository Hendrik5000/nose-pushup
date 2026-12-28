import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DARTS_THROWER_STANCE_STEP,
  clampDartsThrowerStance,
  getDartsThrowerArmRotation,
  getDartsThrowerOffsetPx,
  getDartsThrowerStanceLabel,
  shiftDartsThrowerStance,
} from "../src/lib/darts-thrower";

test("thrower stance changes in fixed steps and stays within the playable lane", () => {
  assert.equal(shiftDartsThrowerStance(0, -1), -DARTS_THROWER_STANCE_STEP);
  assert.equal(shiftDartsThrowerStance(0, 1), DARTS_THROWER_STANCE_STEP);
  assert.equal(shiftDartsThrowerStance(0.95, 1), 1);
  assert.equal(shiftDartsThrowerStance(-0.95, -1), -1);
});

test("thrower stance and horizontal position are safe for invalid and out-of-range values", () => {
  assert.equal(clampDartsThrowerStance(Number.NaN), 0);
  assert.equal(clampDartsThrowerStance(Number.POSITIVE_INFINITY), 0);
  assert.equal(clampDartsThrowerStance(3), 1);
  assert.equal(clampDartsThrowerStance(-3), -1);
  assert.equal(getDartsThrowerOffsetPx(3), 66);
  assert.equal(getDartsThrowerOffsetPx(-3), -66);
});

test("stance labels follow the controlled position", () => {
  assert.equal(getDartsThrowerStanceLabel(-0.2), "links");
  assert.equal(getDartsThrowerStanceLabel(0), "Mitte");
  assert.equal(getDartsThrowerStanceLabel(0.2), "rechts");
});

test("throw angle moves the visible arm while keeping its rotation bounded", () => {
  assert.equal(getDartsThrowerArmRotation(0), 0);
  assert.ok(getDartsThrowerArmRotation(30) > 0);
  assert.ok(getDartsThrowerArmRotation(-30) < 0);
  assert.equal(getDartsThrowerArmRotation(90), 27);
  assert.equal(getDartsThrowerArmRotation(-90), -27);
  assert.equal(getDartsThrowerArmRotation(Number.NaN), 0);
});
