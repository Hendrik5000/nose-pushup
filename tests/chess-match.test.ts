import assert from "node:assert/strict";
import { test } from "node:test";
import { chessDetail, isChessNow, parseChessMatch, readChessEvent } from "../src/lib/chess-match";

const match = { mode: "mira", color: "b", moves: ["e2e4", "a7a8q"], at: 1000 } as const;

test("only a whole game is read again", () => {
  assert.deepEqual(parseChessMatch(JSON.stringify(match)), match);
  for (const broken of [
    null,
    "{",
    "null",
    JSON.stringify({ ...match, at: "now" }),
    JSON.stringify({ ...match, moves: [] }),
    JSON.stringify({ ...match, moves: ["e2e9"] }),
    JSON.stringify({ ...match, mode: "online" }),
    JSON.stringify({ ...match, moves: Array(1201).fill("e2e4") }),
  ])
    assert.equal(parseChessMatch(broken), null);
});

test("only the board in its sandbox is believed", () => {
  const frame = {} as Window;
  const data = { type: "alo:chess:match:v1", ...match, over: false };
  const from = (source: unknown, origin: string, value: unknown = data) =>
    readChessEvent({ source, origin, data: value } as MessageEvent, frame);
  assert.deepEqual(from(frame, "null"), {
    mode: "mira",
    color: "b",
    moves: ["e2e4", "a7a8q"],
    over: false,
  });
  assert.equal(from({}, "null"), null);
  assert.equal(from(frame, "https://alo.example"), null);
  assert.equal(from(frame, "null", { ...data, over: "no" }), null);
  assert.equal(from(frame, "null", { type: "alo:chess:ready:v1" }), "ready");
});

test("it says whose move it is, and after a while it waits", () => {
  assert.equal(chessDetail({ ...match, moves: ["e2e4"] }), "Du bist am Zug");
  assert.equal(chessDetail({ ...match, moves: ["e2e4", "e7e5"] }), "Mira ist am Zug");
  assert.equal(chessDetail({ ...match, mode: "local", moves: ["e2e4"] }), "Schwarz ist am Zug");
  assert.equal(isChessNow(match, 1000 + 29 * 60_000), true);
  assert.equal(isChessNow(match, 1000 + 31 * 60_000), false);
});
