import assert from "node:assert/strict";
import test from "node:test";
import { CALI_PATHS } from "../src/lib/calisthenics.ts";
import { exerciseFamily, exerciseTurn } from "../src/lib/exercise-tone.ts";

test("the main exercises can be told apart by their colour", () => {
  const turns = ["pushup", "situp", "squat", "plank", "burpee"].map(exerciseTurn);
  const distance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  for (const [index, one] of turns.entries())
    for (const other of turns.slice(index + 1)) assert.ok(distance(one, other) >= 50);
});

test("a skill wears the colour of its path, anything else keeps one of its own", () => {
  const path = CALI_PATHS[0];
  for (const skill of path.skills) {
    assert.equal(exerciseFamily(skill.id), path.id);
    assert.equal(exerciseTurn(skill.id), exerciseTurn(path.id));
  }
  for (const id of ["unknown", "constructor", "toString", ""]) {
    assert.equal(typeof exerciseTurn(id), "number");
    assert.equal(exerciseTurn(id), exerciseTurn(id));
  }
});
