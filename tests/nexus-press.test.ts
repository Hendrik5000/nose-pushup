import assert from "node:assert/strict";
import test from "node:test";
import {
  NEXUS_PRESS_IDLE,
  NEXUS_REPLY_PULL,
  nexusPress,
  type NexusPressEvent,
} from "../src/lib/nexus-press.ts";

function play(...events: [NexusPressEvent["type"], number?, number?][]) {
  let state = NEXUS_PRESS_IDLE;
  const effects: string[] = [];
  for (const [type, x = 0, y = 0] of events) {
    const next = nexusPress(state, { type, x, y });
    state = next.state;
    if (next.effect) effects.push(next.effect);
  }
  return { state, effects };
}

test("holding still opens the menu once and letting go does nothing more", () => {
  const { state, effects } = play(["down", 100, 300], ["move", 104, 303], ["hold"], ["up"]);
  assert.deepEqual(effects, ["menu"]);
  assert.equal(state.phase, "idle");
});

test("a short tap has no effect", () => {
  assert.deepEqual(play(["down", 100, 300], ["up"], ["hold"]).effects, []);
});

test("scrolling cancels both the hold and the pull", () => {
  const { effects } = play(
    ["down", 100, 300],
    ["move", 103, 330],
    ["hold"],
    ["move", 300, 330],
    ["up"],
  );
  assert.deepEqual(effects, []);
});

test("pulling right past the threshold replies on release, with one haptic tick", () => {
  const far = 100 + 10 + NEXUS_REPLY_PULL + 40;
  const { effects } = play(
    ["down", 100, 300],
    ["move", 115, 301],
    ["move", far, 306],
    ["move", far + 5, 306],
    ["up"],
  );
  assert.deepEqual(effects, ["armed", "reply"]);
});

test("pulling back before release cancels the reply", () => {
  const { effects } = play(
    ["down", 100, 300],
    ["move", 115, 300],
    ["move", 200, 300],
    ["move", 120, 300],
    ["up"],
  );
  assert.deepEqual(effects, ["armed"]);
});

test("the bubble follows the finger, then resists and never leaves its limit", () => {
  let previous = 0;
  let state = nexusPress(NEXUS_PRESS_IDLE, { type: "down", x: 100, y: 300 }).state;
  for (let x = 112; x < 700; x += 12) {
    state = nexusPress(state, { type: "move", x, y: 300 }).state;
    assert.ok(state.pull >= previous && state.pull <= 84);
    previous = state.pull;
  }
  assert.equal(previous, 84);
});

test("pulling left, a cancelled touch and the screen edge stay with the browser", () => {
  assert.deepEqual(play(["down", 200, 300], ["move", 120, 300], ["up"]).effects, []);
  assert.deepEqual(play(["down", 100, 300], ["cancel"], ["hold"]).effects, []);
  assert.deepEqual(play(["down", 12, 300], ["hold"], ["move", 200, 300], ["up"]).effects, []);
});
