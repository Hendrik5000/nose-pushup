import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const sports = readFileSync(new URL("../src/lib/sports-store.ts", import.meta.url), "utf8");
const chess = readFileSync(new URL("../private-game-preview/chess.html", import.meta.url), "utf8");

test("Sports always normalizes raw OpenLigaDB arrays before using match IDs and team names", () => {
  assert.match(sports, /matches: tag\(parseFootballMatches\(value\), competition, dataset\)/);
  assert.match(sports, /matches: tag\(parseNationalEvents\(value\), competition/);
  assert.doesNotMatch(sports, /value as (FootballMatch|SportsMatch)\[\]/);
});

test("Chess uses eight shrinkable columns and retains board focus after a move", () => {
  assert.match(chess, /grid-template-columns:repeat\(8,minmax\(0,1fr\)\)/);
  assert.match(chess, /grid-template-rows:repeat\(8,minmax\(0,1fr\)\)/);
  assert.match(chess, /button\.tabIndex=s===boardCursor\?0:-1/);
  assert.match(chess, /ArrowUp:\[-1,0\],ArrowDown:\[1,0\]/);
  assert.match(chess, /if\(focusSquare&&!disabled\)buttons\.get\(focusSquare\)\?\.focus/);
  assert.match(chess, /<summary>Zugverlauf<\/summary>/);
});
