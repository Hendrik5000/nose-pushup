import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readNeonhainScreen } from "../src/lib/neonhain-screen";

const frame = {} as Window;
const from = (data: unknown, source: unknown = frame, origin = "null") =>
  readNeonhainScreen({ source, origin, data } as MessageEvent, frame);

test("only the sandboxed game itself can say which screen it shows", () => {
  const message = { type: "alo:neonhain:screen:v1", screen: "playing" };
  assert.equal(from(message), "playing");
  assert.equal(from({ ...message, screen: "ended" }), "ended");
  for (const screen of ["", "constructor", null, 1, undefined])
    assert.equal(from({ ...message, screen }), null);
  assert.equal(from({ ...message, type: "alo:neonhain:pause" }), null);
  assert.equal(from(message, {}), null);
  assert.equal(from(message, frame, "https://alo.example"), null);
  assert.equal(from(null), null);
  assert.equal(readNeonhainScreen({ source: null, origin: "null", data: message }, null), null);
});

test("the game reports every change between menu and drive", () => {
  const game = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
  assert.match(game, /function showOverlay\(mode\) \{\s*clearInputs\(\);\s*showScreen\(mode\);/);
  assert.match(game, /overlay\.classList\.add\("hidden"\);\s*showScreen\("playing"\);/);
  // Every suit can be chosen, and the choice always reaches the flight.
  const suits = [...game.matchAll(/name="vector-suit" value="(\d)"/g)].map(([, value]) => value);
  assert.deepEqual(suits.sort(), ["0", "1", "2", "3"]);
  assert.equal(game.match(/name="vector-suit" value="\d" checked/g)?.length, 1);
});

test("the start menu has a plain ground and draws no city behind it", () => {
  const game = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
  // A few unseen pictures warm the first street up, then the menu costs no 3D work at all.
  assert.match(game, /let menuPictures = \d;/);
  assert.match(
    game,
    /if \(!benchmark && menuRests\(\)\) \{\s*resize\(\);\s*renderGarage\(now, dt\);\s*return;/,
  );
  assert.match(game, /#overlay\[data-mode="intro"\] \{\s*background: [^;]*var\(--menu-ink\);/);
});
