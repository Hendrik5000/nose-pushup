import assert from "node:assert/strict";
import test from "node:test";
import { createSquatWatch, gradeSquat, squatPose, type BodyPoint } from "../src/lib/squat-form";

/** A body seen from the side in a picture of 640 by 480, built from two angles. */
function body(knee: number, lean: number, visibility = 0.9): BodyPoint[] {
  const points: BodyPoint[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  const rad = Math.PI / 180;
  const at = (x: number, y: number) => ({ x: x / 640, y: y / 480, visibility });
  const [kx, ky] = [320, 300];
  const [hx, hy] = [
    kx - 100 * Math.sin((180 - knee) * rad),
    ky - 100 * Math.cos((180 - knee) * rad),
  ];
  points[27] = at(kx, ky + 100);
  points[25] = at(kx, ky);
  points[23] = at(hx, hy);
  points[11] = at(hx + 120 * Math.sin(lean * rad), hy - 120 * Math.cos(lean * rad));
  return points;
}

test("the angles are those of the body, not of the stretched picture", () => {
  for (const [knee, lean] of [
    [175, 5],
    [90, 40],
    [120, 60],
  ]) {
    const pose = squatPose(body(knee, lean), 640, 480)!;
    assert.ok(Math.abs(pose.knee - knee) < 0.01, `${pose.knee}`);
    assert.ok(Math.abs(pose.lean - lean) < 0.01, `${pose.lean}`);
  }
  assert.equal(squatPose(body(90, 40, 0.3), 640, 480), null);
  assert.equal(squatPose([], 640, 480), null);
});

const run = (knees: number[], lean = 30, step = 400) => {
  const watch = createSquatWatch();
  return knees.flatMap((knee, index) => watch({ knee, lean }, index * step).rep ?? []);
};

test("a repetition counts once, back at the top, and only when it went down", () => {
  assert.equal(run([175, 140, 110, 92, 110, 140]).length, 0);
  assert.equal(run([175, 140, 110, 92, 110, 140, 170, 175]).length, 1);
  assert.equal(run([175, 135, 130, 170, 175]).length, 0);
  // Trembling at the bottom is not another one.
  assert.equal(run([175, 110, 95, 128, 95, 128, 170]).length, 1);
  assert.equal(run([175, 110, 90, 165, 175, 110, 90, 165]).length, 2);
});

test("the grade follows depth, upper body and tempo and never leaves 1 to 5", () => {
  assert.deepEqual(gradeSquat(92, 35, 2000), {
    grade: 5,
    full: true,
    depth: 92,
    hipDeviation: 35,
    tempoMs: 2000,
    cue: null,
  });
  assert.equal(gradeSquat(122, 35, 2000).cue, "Tiefer");
  assert.equal(gradeSquat(122, 35, 2000).full, false);
  assert.equal(gradeSquat(105, 35, 2000).grade, 4);
  assert.equal(gradeSquat(92, 65, 2000).cue, "Brust hoch");
  assert.equal(gradeSquat(92, 35, 500).cue, "Langsamer");
  assert.ok(gradeSquat(124, 80, 100).grade >= 1);
});

test("squats require an upright start and discard interrupted or invalid tracking", () => {
  assert.equal(run([90, 165, 175]).length, 0);
  assert.equal(run([90, 175, 110, 90, 170]).length, 1);
  const watch = createSquatWatch();
  watch({ knee: 175, lean: 30 }, 0);
  watch({ knee: 100, lean: 30 }, 400);
  watch(null, 800);
  assert.equal(watch({ knee: 175, lean: 30 }, 1200).rep, undefined);
  watch({ knee: 100, lean: 30 }, 1600);
  assert.equal(watch({ knee: 175, lean: 30 }, 5000).rep, undefined);
  assert.equal(squatPose(body(90, 40), 0, 480), null);
  const invalid = body(90, 40);
  invalid[23].x = NaN;
  assert.equal(squatPose(invalid, 640, 480), null);
  const degenerate = body(90, 40);
  degenerate[23] = { ...degenerate[25] };
  assert.equal(squatPose(degenerate, 640, 480), null);
});
