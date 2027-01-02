import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chance } from "./world-chance.ts";
import { WORLD, WORLD_THINGS, worldOf, worldReach, skyAt } from "./world.ts";
import { lifeLevel, lifeSkills, reconcileLifeFacts } from "./life-rpg.ts";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
assert.equal(
  read("./world.ts")
    .replace('from "./world-chance.ts"', 'from "./arcade"')
    .replace('from "./life-rpg.ts"', 'from "./life-rpg"'),
  read("../src/lib/world.ts"),
  "Web geometry drifted",
);
assert.equal(
  read("./world-chance.ts").trim(),
  read("../src/lib/friend-code.ts").split("\n\n/**", 1)[0].trim(),
  "Web deterministic chance drifted",
);
const webShapes = read("../src/components/tools/WorldTool.tsx")
  .split("const SHAPES:")[1]
  .split("\nfunction Island(")[0];
const nativeShapes = read("./NativeWorld.js")
  .split("const SHAPES =")[1]
  .split("\nexport function WorldIsland(")[0];
const paths = (source) => [...source.matchAll(/\bd="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(paths(nativeShapes), paths(webShapes), "Actual original SVG shapes drifted");
const facts = reconcileLifeFacts({ workouts: 5, battles: 0, friends: 2, longestStreak: 7 }).facts;
const skills = lifeSkills(facts);
assert.deepEqual(
  skills.map((s) => s.level),
  [2, 1, 1, 2, 1, 2],
);
assert.equal(lifeLevel(skills).level, 4);
const initial = worldOf(skills),
  again = worldOf(skills);
assert.deepEqual(initial, again);
assert.equal(initial.length, 9);
assert(
  initial.every(
    (i) => i.x >= 0 && i.x <= 400 && i.y >= 0 && i.y <= 300 && i.mood >= 0 && i.mood < 1,
  ),
);
assert(initial.every((v, i) => !i || v.y >= initial[i - 1].y));
assert.equal(WORLD_THINGS.strength.many, "Berge");
assert.equal(worldReach(lifeSkills(reconcileLifeFacts({}).facts)), 78);
assert(worldReach(skills) > 78 && worldReach(skills) < 170);
assert.deepEqual([0, 5, 6, 8, 9, 17, 18, 20, 21, 23].map(skyAt), [
  "night",
  "night",
  "morning",
  "morning",
  "day",
  "day",
  "evening",
  "evening",
  "night",
  "night",
]);
const a = chance("world mind"),
  b = chance("world mind");
assert.deepEqual(Array.from({ length: 10 }, a), Array.from({ length: 10 }, b));
const allHigh = lifeSkills(
  reconcileLifeFacts(Object.fromEntries(Object.keys(facts).map((key) => [key, 10000]))).facts,
);
assert.equal(worldOf(allHigh).length, 120);
assert(worldReach(allHigh) < 170);
assert(worldOf(allHigh).every((v) => Math.abs(v.x - WORLD.x) < 170));
console.log(
  "Native world matches Web geometry, seed and all original shape paths; bounded deterministic island verified",
);
