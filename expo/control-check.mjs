import assert from "node:assert/strict";
import { DEFAULT_SPACES, parseSpaces, spaceAt } from "./space-schedule.ts";
import { PLANETS, frontTurn, placeOf, TILT } from "./universe.ts";
const auto = { ...DEFAULT_SPACES, auto: true };
for (const [hour, space] of [
  [0, "night"],
  [6, "night"],
  [7, "school"],
  [15, "gym"],
  [18, "gaming"],
  [21, "night"],
])
  assert.equal(spaceAt(auto, new Date(2026, 11, 28, hour)), space);
assert.equal(spaceAt(auto, new Date(2026, 11, 27, 9)), null);
assert.equal(spaceAt({ ...auto, auto: false, chosen: "gym" }, new Date(2026, 11, 27, 9)), "gym");
assert.deepEqual(parseSpaces("{"), DEFAULT_SPACES);
assert.equal(parseSpaces(JSON.stringify({ starts: { gym: 1500 } })).starts.gym, 900);
for (const p of PLANETS) {
  const target = placeOf(p.orbit, p.at, frontTurn(p.at), TILT.first);
  assert(Math.abs(target.x) < 1e-8 && target.near > 0);
  for (const tilt of [TILT.first, TILT.min, TILT.max]) {
    for (let angle = 0; angle < 360; angle += 15) {
      const point = placeOf(p.orbit, p.at, angle, tilt);
      assert(Math.abs(point.x * 0.43) < 0.5 && Math.abs(point.y * 0.43) < 0.5);
    }
  }
}
console.log("Dashboard schedule, weekend, midnight and planet projections passed");
