import assert from "node:assert/strict";
import { test } from "node:test";
import {
  inspectMazeRows,
  startMaze,
  moveMaze,
  type MazeDirection,
} from "../src/lib/marketplace-maze";
import {
  parseMarketplaceMiraManifestReply,
  validateMarketplaceAuthoredManifest,
} from "../src/lib/marketplace-authoring";
import { reviewMarketplaceDraft } from "../src/lib/marketplace-draft-quality";
import { describeMarketplaceFunctionality } from "../src/lib/marketplace-runtime";
const level = { name: "Hafen", rows: ["#####", "#S.C#", "#.#G#", "#...#", "#####"] };
const block = {
  type: "maze-game",
  title: "Hafenflucht",
  instructions: "Sammle den Kristall und erreiche die Flagge.",
  theme: "ocean",
  collectible: "Kristalle",
  levels: [level],
};
test("custom two-dimensional map validated and renderable", () => {
  const app = parseMarketplaceMiraManifestReply(
    JSON.stringify({
      schemaVersion: 3,
      name: "Hafen",
      description: "Finde den Weg",
      icon: "game",
      blocks: [block],
    }),
  );
  assert.equal(app.blocks[0].type, "maze-game");
  assert.ok(Object.isFrozen(app.blocks[0]));
  assert.equal(reviewMarketplaceDraft(app).localInteractions, 1);
  assert.equal(describeMarketplaceFunctionality(app).label, "Individuelles Mini-Spiel");
});
test("rejects malformed, unreachable, exit-gated and oversized maps", () => {
  for (const rows of [
    ["####", "#S.#", "#G#", "####"],
    ["#####", "#S#G#", "#####", "#C..#", "#####"],
    ["#####", "#SGC#", "#####", "#...#", "#####"],
    ["#####", "#S.X#", "#..G#", "#...#", "#####"],
    ["#####", "#S.S#", "#..G#", "#...#", "#####"],
    Array.from({ length: 12 }, () => "#".repeat(12)),
  ])
    assert.throws(() => inspectMazeRows(rows));
  assert.throws(() =>
    validateMarketplaceAuthoredManifest({
      schemaVersion: 2,
      name: "Hafen",
      description: "Finde den Weg",
      icon: "game",
      blocks: [block],
      game: {},
    }),
  );
});
test("movement respects walls, locks exit until coin, counts coin once, reaches goal and freezes after win", () => {
  let state = startMaze(level);
  state = moveMaze(level, state, "up");
  assert.equal(state.steps, 0);
  for (const d of ["down", "down", "right", "right"] as MazeDirection[])
    state = moveMaze(level, state, d);
  state = moveMaze(level, state, "up");
  assert.equal(state.won, false);
  assert.equal(state.steps, 4);
  for (const d of [
    "left",
    "left",
    "up",
    "up",
    "right",
    "right",
    "left",
    "right",
    "down",
  ] as MazeDirection[])
    state = moveMaze(level, state, d);
  assert.equal(state.won, true);
  assert.equal(state.collected.length, 1);
  assert.deepEqual(moveMaze(level, state, "left"), state);
  assert.equal(startMaze(level).collected.length, 0);
});
