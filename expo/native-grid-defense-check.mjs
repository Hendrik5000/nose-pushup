import {
  COLS,
  ROWS,
  TILE,
  WIDTH,
  PATH_LENGTH,
  positionAt,
  roster,
  freshGrid,
  chooseTower,
  pressCell,
  sellTower,
  startWave,
  stepGrid,
  resetGrid,
} from "./grid-defense-native.js";
const assert = (condition, label) => {
  if (!condition) throw Error(label);
  passed.push(label);
};
const passed = [];
let g = freshGrid();
assert(g.credits === 320 && g.core === 100 && g.wave === 0, "initial");
assert(
  roster(1).length === 8 && roster(2).includes("runner") && roster(3).includes("armor"),
  "wave types",
);
assert(positionAt(PATH_LENGTH).x === WIDTH + TILE / 2, "route endpoint");
chooseTower(g, "pulse");
pressCell(g, 2, 4);
assert(g.towers.length === 0 && g.credits === 320, "reject route");
pressCell(g, 2, 3);
assert(g.towers.length === 1 && g.credits === 250, "place and charge");
pressCell(g, 2, 3);
assert(g.selectedId === g.towers[0].id, "select occupied");
sellTower(g);
assert(g.towers.length === 0 && g.credits === 285, "50% refund");
chooseTower(g, "mortar");
pressCell(g, 3, 3);
pressCell(g, 4, 3);
pressCell(g, 6, 3);
assert(g.towers.length === 2 && g.credits === 35, "reject unaffordable");
startWave(g);
assert(g.wave === 1 && g.queue.length === 8, "start");
g.paused = true;
const snapshot = JSON.stringify(g);
stepGrid(g, 0.04);
chooseTower(g, "rapid");
pressCell(g, 0, 0);
sellTower(g);
startWave(g);
assert(snapshot === JSON.stringify(g), "pause freezes simulation and controls");
g.paused = false;
g.confirming = true;
stepGrid(g, 0.04);
assert(g.queue.length === 8, "confirmation freezes");
g.confirming = false;
for (let i = 0; i < 200; i++) stepGrid(g, 0.04);
assert(
  g.enemies.length > 0 && g.towers.some((t) => t.angle !== -Math.PI / 2),
  "moving enemies and tower animation",
);
let loss = freshGrid();
startWave(loss);
for (let i = 0; i < 2500 && loss.phase === "wave"; i++) stepGrid(loss, 0.04);
assert(
  loss.core === 4 && loss.completed === 1 && loss.credits === 387,
  "escapes reduce core; cleared wave bonus",
);
startWave(loss);
for (let i = 0; i < 2500 && loss.phase === "wave"; i++) stepGrid(loss, 0.04);
assert(loss.core === 0 && loss.phase === "lost" && loss.finished === 1, "game over");
let win = freshGrid();
chooseTower(win, "pulse");
for (const [x, y] of [
  [0, 3],
  [2, 3],
  [4, 3],
  [5, 4],
])
  pressCell(win, x, y);
assert(win.credits === 40 && win.towers.length === 4, "four towers");
startWave(win);
for (let i = 0; i < 2500 && win.phase === "wave"; i++) stepGrid(win, 0.04);
assert(win.completed === 1 && win.credits > 107 && win.core > 0, "actual defeats reward credits");
const reset = resetGrid(win);
assert(
  reset.wave === 0 &&
    reset.core === 100 &&
    reset.towers.length === 0 &&
    reset.best === 1 &&
    reset.aborted === 1,
  "reset and session stats",
);
assert(freshGrid().best === 0, "new session isolated");
console.log(passed.length + " Grid Defense assertions passed");
