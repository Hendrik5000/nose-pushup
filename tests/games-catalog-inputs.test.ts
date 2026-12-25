import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ALO_GAMES, filterGamesByInput, gameInputLabel } from "../src/lib/games-catalog";

test("input filters list only games with corresponding implemented controls", () => {
  assert.equal(filterGamesByInput(ALO_GAMES, "all").length, 5);
  assert.equal(filterGamesByInput(ALO_GAMES, "touch").length, 5);
  assert.deepEqual(
    filterGamesByInput(ALO_GAMES, "keyboard").map((entry) => entry.game),
    ["kupferkern", "neon-starfighter", "chess", "neonhain-city-drive"],
  );
  assert.deepEqual(
    filterGamesByInput(ALO_GAMES, "controller").map((entry) => entry.game),
    ["neonhain-city-drive"],
  );
  assert.equal(gameInputLabel("keyboard"), "Tastatur");
});

test("filtering does not mutate catalog or remove other game modes", () => {
  const snapshot = ALO_GAMES.map((entry) => entry.game);
  filterGamesByInput(ALO_GAMES, "touch").reverse();
  assert.deepEqual(
    ALO_GAMES.map((entry) => entry.game),
    snapshot,
  );
  const chess = ALO_GAMES.find((entry) => entry.game === "chess");
  assert.match(chess?.modes ?? "", /Zwei Spieler.*lokalen Mira-Bot/);
  assert.ok(ALO_GAMES.every((entry) => entry.instructions.length > 10 && entry.modes.length > 10));
});

test("the published game files contain the declared input affordances", () => {
  const readGame = (name: string) => readFileSync(`private-game-preview/${name}.html`, "utf8");
  assert.match(readGame("grid-defense"), /canvas.addEventListener\("pointerdown"/);
  assert.match(readGame("kupferkern"), /button.type = "button"/);
  assert.match(readGame("neon-starfighter"), /Pfeiltasten oder WASD/);
  assert.match(readGame("chess"), /button.addEventListener\('keydown'/);
  assert.match(readGame("neonhain-city-drive"), /Controller-Verbindung testen/);
});

test("catalog info is independent of play links and favorite controls", () => {
  const source = readFileSync("src/routes/_authenticated/games.tsx", "utf8");
  assert.match(source, /filterGamesByInput\(GAMES, inputFilter\)/);
  assert.match(source, /aria-expanded=\{detailsGame === entry.game\}/);
  assert.match(source, /hidden=\{detailsGame !== entry.game\}/);
  assert.match(source, /onClick=\{\(\) => toggleFavorite\(entry.game\)\}/);
  assert.match(source, /const latest = lastAvailableGame\(gameExtras, available\)/);
});
