import test from "node:test";
import assert from "node:assert/strict";
import {
  allPracticeSolutions,
  checkPracticeMove,
  practiceBoard,
  practiceMove,
  PRACTICE_PUZZLES,
} from "../src/lib/chess-practice.ts";

const index = (square: string) => (8 - Number(square[1])) * 8 + "abcdefgh".indexOf(square[0]);

// Independently checked against the bundled Stockfish 19 Lite using perft
// and Checkers for every legal reply from the four original positions.
test("every mate-in-one solution matches Stockfish, including alternative moves", () => {
  const expected = [
    ["f7e8", "f7f8", "f7g7", "f7h7"],
    ["a1a8"],
    ["c2a2", "c2b2", "c2c1", "c2d1"],
    ["b5a5"],
  ];
  for (const [i, puzzle] of PRACTICE_PUZZLES.entries()) {
    assert.deepEqual(allPracticeSolutions(puzzle), expected[i]);
    for (const move of expected[i])
      assert.equal(
        checkPracticeMove(puzzle, index(move.slice(0, 2)), index(move.slice(2))).kind,
        "mate",
      );
  }
});

test("illegal moves and legal non-mating moves cannot count as success", () => {
  const first = PRACTICE_PUZZLES[0];
  const rook = PRACTICE_PUZZLES[1];
  assert.equal(checkPracticeMove(first, index("h8"), index("g8")).kind, "illegal");
  assert.equal(checkPracticeMove(first, index("f7"), index("h8")).kind, "illegal");
  assert.equal(checkPracticeMove(rook, index("a1"), index("b2")).kind, "illegal");
  assert.equal(checkPracticeMove(rook, index("a1"), index("a2")).kind, "not-mate");
  assert.equal(practiceMove(practiceBoard(first), "w", -1, 23), null);
  assert.equal(checkPracticeMove(rook, index("g6"), index("h7")).kind, "illegal");
});
