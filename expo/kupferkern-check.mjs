import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getStage,
  tracePower,
  startPuzzle,
  turnPuzzle,
  undoPuzzle,
  hintPuzzle,
  recordStars,
  isOpen,
  validProgress,
  firstUnsolved,
  starsFor,
  HINT_COST,
} from "./kupferkern-game.js";

// Assert the native seed, dimensions, layout, fixed pieces and target paths match
// the authored Web puzzles; evaluate only pure data/rules, never browser runtime.
const web = readFileSync(
  new URL("../private-game-preview/kupferkern.html", import.meta.url),
  "utf8",
);
const between = (start, end) => {
  const a = web.indexOf(start),
    b = web.indexOf(end, a + start.length);
  assert(a >= 0 && b > a, "Web puzzle rule boundaries changed");
  return web.slice(a, b);
};
const getWebStage = new Function(
  between("const DELTAS", "const boardElement") +
    "const stageCache = [];" +
    between("function getPiecePorts", "function createInitialBoard") +
    between("function tracePower", "function starsFor") +
    "return getStage;",
)();
let totalMoves = 0,
  progress = {};
for (let index = 0; index < 60; index++) {
  const stage = getStage(index);
  assert.deepEqual(stage, getWebStage(index), "Puzzle " + (index + 1));
  let state = startPuzzle(index);
  assert(!tracePower(stage, state.pieces).powered);
  const piece = state.pieces.find((p) => p.wired && !p.fixed);
  const twisted = turnPuzzle(state, piece.id);
  if (!tracePower(stage, twisted.pieces).powered) {
    assert.equal(twisted.moves, 1);
    assert.deepEqual(undoPuzzle(twisted), state);
  }
  for (const fixed of state.pieces.filter((p) => p.fixed))
    assert.equal(turnPuzzle(state, fixed.id), state);
  assert.equal(turnPuzzle(state, "unknown"), state);
  assert.equal(recordStars(progress, state), progress);
  let count = 0;
  while (!tracePower(stage, state.pieces).powered) {
    const next = hintPuzzle(state);
    assert.notEqual(next, state, "Hint must advance solvable puzzle");
    assert.equal(next.moves, state.moves + HINT_COST);
    if (!tracePower(stage, next.pieces).powered) assert.deepEqual(undoPuzzle(next), state);
    state = next;
    assert(++count <= stage.pieces.length);
  }
  assert.equal(turnPuzzle(state, piece.id), state);
  assert.equal(undoPuzzle(state), state);
  assert.equal(hintPuzzle(state), state);
  assert(isOpen(progress, index));
  progress = recordStars(progress, state);
  assert.equal(progress[index], starsFor(stage, state.moves));
  assert(validProgress(progress));
  totalMoves += state.moves;
}
assert.equal(Object.keys(progress).length, 60);
assert.equal(firstUnsolved(progress), 59);
assert(isOpen({}, 0) && isOpen({}, 1) && isOpen({}, 2) && !isOpen({}, 3));
assert(isOpen({ 1: 1 }, 3) && !isOpen({ 1: 1 }, 4));
assert(
  !validProgress(null) &&
    !validProgress([]) &&
    !validProgress({ 60: 1 }) &&
    !validProgress({ "-1": 1 }) &&
    !validProgress({ 2: 4 }) &&
    !validProgress({ 2: "3" }),
);
assert.equal(firstUnsolved({ 0: 3, 1: 2, 3: 1 }), 2);
assert.throws(() => startPuzzle(-1));
console.log(
  "Kupferkern: 60 exact Web puzzle layouts, every puzzle solved, " +
    totalMoves +
    " hint costs, fixed pieces, unlocks, undo, stars and invalid storage checked",
);
