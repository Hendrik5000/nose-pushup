import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createConnectGame,
  playConnect,
  chooseConnectMove,
} from "../src/lib/marketplace-connect-game";
import {
  parseMarketplaceMiraManifestReply,
  validateMarketplaceAuthoredManifest,
} from "../src/lib/marketplace-authoring";
import { reviewMarketplaceDraft } from "../src/lib/marketplace-draft-quality";
import { describeMarketplaceFunctionality } from "../src/lib/marketplace-runtime";
const run = (moves: number[], target = 4) =>
  moves.reduce((s, c) => playConnect(s, c, target), createConnectGame(6, 7));
test("gravity and horizontal, vertical and diagonal wins", () => {
  assert.equal(run([0]).board[5][0], 1);
  assert.equal(run([0, 0, 1, 1, 2, 2, 3]).winner, 1);
  assert.deepEqual(
    new Set(run([0, 0, 1, 1, 2, 2, 3]).winningCells),
    new Set(["5-0", "5-1", "5-2", "5-3"]),
  );
  assert.equal(run([0, 1, 0, 1, 0, 1, 0]).winner, 1);
  assert.equal(run([0, 1, 1, 2, 3, 2, 2, 3, 4, 3, 3]).winner, 1);
  assert.equal(run([0, 1, 0, 1, 0], 3).winner, 1);
});
test("rejects full columns and invalid moves and freezes completed game", () => {
  let state = createConnectGame(4, 4);
  assert.strictEqual(playConnect(state, -1, 4), state);
  for (let i = 0; i < 4; i++) state = playConnect(state, 0, 4);
  assert.strictEqual(playConnect(state, 0, 4), state);
  assert.strictEqual(playConnect(state, 0.5, 4), state);
  const win = run([0, 1, 0, 1, 0, 1, 0]);
  assert.strictEqual(playConnect(win, 2, 4), win);
});
test("computer wins if possible, otherwise blocks immediate win", () => {
  assert.equal(chooseConnectMove(run([0, 1, 0, 1, 0]), 4), 0);
  assert.equal(chooseConnectMove(run([0, 1, 0, 1, 2, 1, 2]), 4), 1);
  assert.equal(chooseConnectMove(run([0, 1, 0, 1, 0, 1, 0]), 4), null);
});
test("draw stops play", () => {
  const board = [
    [0, 2, 1, 1],
    [1, 1, 2, 2],
    [2, 2, 1, 1],
    [1, 1, 2, 2],
  ] as const;
  const state = playConnect({ board, turn: 2, winner: 0, draw: false }, 0, 4);
  assert.equal(state.draw, true);
  assert.equal(state.winner, 0);
  assert.equal(chooseConnectMove(state, 4), null);
});
const block = {
  type: "connect-game",
  title: "Planetenduell",
  instructions: "Vier Sterne in eine Reihe.",
  theme: "space",
  players: ["Sterne", "Monde"],
  rows: 6,
  columns: 7,
  target: 4,
};
const app = {
  schemaVersion: 3,
  name: "Planetenduell",
  description: "Erobere das Sternenfeld.",
  icon: "game",
  blocks: [block],
};
test("custom manifest gives real interactive game and rejects unsafe/unsupported variations", () => {
  const manifest = parseMarketplaceMiraManifestReply(JSON.stringify(app));
  assert.equal(manifest.blocks[0].type, "connect-game");
  assert.equal(reviewMarketplaceDraft(manifest).localInteractions, 1);
  assert.equal(describeMarketplaceFunctionality(manifest).label, "Individuelles Mini-Spiel");
  for (const candidate of [
    { ...block, rows: 100 },
    { ...block, columns: 3 },
    { ...block, target: 8 },
    { ...block, players: ["a", "A"] },
    { ...block, script: "alert(1)" },
  ])
    assert.throws(() => validateMarketplaceAuthoredManifest({ ...app, blocks: [candidate] }));
});
