import assert from "node:assert/strict";
import {
  BOARD,
  BOARD_PENS,
  addBoardPoint,
  boardPath,
  decodedPoints,
  normalizedPoint,
  validStrokes,
  createBoardStore,
} from "./native-whiteboard.js";
assert.deepEqual(BOARD, { width: 900, height: 600, paper: "#121212" });
assert.equal(BOARD_PENS[5][1], BOARD.paper);
const a = normalizedPoint(50, 25, 100, 100),
  b = normalizedPoint(100, 100, 100, 100);
assert.deepEqual(decodedPoints(a), [[450, 150]]);
assert.deepEqual(decodedPoints(b), [[900, 600]]);
assert.equal(normalizedPoint(0, 0, 0, 100), "");
assert.equal(decodedPoints("zzzz"), null);
let strokes = addBoardPoint([], 1, a, false);
strokes = addBoardPoint(strokes, 1, b, true);
assert.equal(boardPath(strokes[0]), "M450 150 L900 600");
assert.equal(addBoardPoint(strokes, 1, b, true), strokes);
strokes = addBoardPoint(strokes, 5, a, false);
assert.equal(strokes.length, 2);
assert.equal(validStrokes([{ pen: 6, points: a }]), false);
assert.equal(validStrokes([{ pen: 1, points: a.repeat(401) }]), false);
const m = new Map(),
  storage = {
    getItemAsync: async (k) => m.get(k) ?? null,
    setItemAsync: async (k, v) => m.set(k, v),
  },
  s = createBoardStore(storage);
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
  current = () => true;
const row = { id: id(1), title: "Test", text: "Notiz", strokes, version: "" };
const [saved] = await s.change("a", current, row, id(2));
assert.deepEqual(await s.read("a", current), [saved]);
assert.deepEqual(await s.read("b", current), []);
await assert.rejects(s.change("a", current, row, id(3)), /inzwischen/);
await assert.rejects(s.change("b", current, saved, id(3)), /inzwischen/);
await assert.rejects(
  s.change("a", () => false, saved, id(3)),
  /gewechselt/,
);
assert.deepEqual(await s.change("a", current, saved, id(3), true), []);
assert.equal((await s.change("a", current, { ...saved, version: "" }, id(4)))[0].version, id(4));
m.set("tools.board.corrupt", "[]x");
await assert.rejects(s.read("corrupt", current));
assert.equal(m.get("tools.board.corrupt"), "[]x");
console.log(
  "Whiteboard: original geometry, bounded paths, eraser, owner isolation, revision checks, deletion and restoration passed",
);
