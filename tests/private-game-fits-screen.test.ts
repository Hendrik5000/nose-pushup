import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const game = (name: string) =>
  readFileSync(new URL(`../private-game-preview/${name}.html`, import.meta.url), "utf8");

test("the boards follow the height of the window, so they never run out of it", () => {
  assert.match(game("chess"), /grid-template-columns:minmax\(300px,min\(calc\(100dvh - 300px\)/);
  assert.match(game("grid-defense"), /--board:clamp\(420px,calc\(\(100dvh - 326px\) \* 1\.4444\)/);
  assert.match(
    game("kupferkern"),
    /--board:min\(100%,calc\(\(100dvh - 330px\) \* var\(--cols,5\) \/ var\(--rows,5\)\),560px\)/,
  );
});

test("the chess settings come after the board, not between the player and the game", () => {
  const chess = game("chess");
  assert.ok(chess.indexOf('id="board"') < chess.indexOf("<summary>Partie-Einstellungen</summary>"));
});

test("the games do not shout or explain how they are delivered", () => {
  for (const name of ["chess", "grid-defense", "kupferkern", "neon-starfighter"]) {
    assert.doesNotMatch(
      game(name),
      /AM ZUG|BAUPHASE|MIRA DENKT|Alo-Konto erforderlich|Geschützte Auslieferung|Command Center/,
      name,
    );
  }
});
