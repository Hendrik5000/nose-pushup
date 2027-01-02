import test from "node:test";
import assert from "node:assert/strict";
import {
  aim,
  createRun,
  createSession,
  discharge,
  pause,
  purchase,
  rank,
  step,
  tryHack,
} from "../expo/neon-starfighter.mjs";

const rng = () => 0.5;
test("class, upgrades, weapons and credit guards", () => {
  const s = createSession();
  s.cls = "valkyrie";
  assert.match(purchase(s, "upgrade", "shield"), /Nicht genug/);
  s.credits = 1600;
  assert.match(purchase(s, "upgrade", "shield"), /Stufe 2/);
  assert.match(purchase(s, "weapon", "scatter"), /ausgerüstet/);
  assert.equal(s.credits, 800);
  const g = createRun(s, rng);
  assert.equal(g.maxShield, 190);
  assert.equal(g.enemies.length, 5);
  step(g, s, 0.016, rng);
  assert.equal(g.shots.length, 3);
  assert.equal(rank(8000), "Veteran");
});
test("bounded touch movement and freeze during pause", () => {
  const s = createSession(),
    g = createRun(s, rng);
  aim(g, 2, -1);
  assert.deepEqual(g.ship, { x: 0.95, y: 0.18 });
  pause(g, true);
  aim(g, 0.1, 0.4);
  step(g, s, 0.032, rng);
  assert.deepEqual(g.ship, { x: 0.95, y: 0.18 });
  assert.equal(g.shots.length, 0);
  pause(g, false);
  step(g, s, 0.032, rng);
  assert.equal(g.shots.length, 2);
});
test("actual projectile hit increments score, combo, charge, mission only once", () => {
  const s = createSession(),
    g = createRun(s, rng);
  const hit = () => {
    g.enemies = [
      { x: 0.5, y: 0.25, v: 0, hp: 1, elite: false, t: 0, cool: 60 },
    ];
    g.shots = [{ x: 0.5, y: 0.25, vx: 0, vy: 0, dmg: 1 }];
    step(g, s, 0.016, rng);
  };
  hit();
  assert.equal(g.kills, 1);
  assert.equal(g.score, 50);
  assert.equal(g.emp, 6);
  assert.equal(s.credits, 50);
  hit();
  assert.equal(g.kills, 2);
  assert.equal(g.score, 150);
  assert.equal(s.credits, 50);
});
test("sector hack respects pause, validates timing, advances to fifth sector boss", () => {
  const s = createSession(),
    g = createRun(s, rng);
  g.wave = 4;
  g.enemies = [];
  step(g, s, 0.016, rng);
  assert.equal(g.mode, "hacking");
  pause(g, true);
  assert.equal(tryHack(g, s), false);
  pause(g, false);
  g.hack.angle = g.hack.start + 2;
  assert.equal(tryHack(g, s), false);
  g.hack.angle = g.hack.start + 0.1;
  assert.equal(tryHack(g, s), true);
  assert.equal(s.credits, 100);
  assert.equal(tryHack(g, s), false);
  for (let i = 0; i < 60; i++) step(g, s, 0.032, rng);
  assert.equal(g.wave, 5);
  assert.ok(g.boss);
  assert.equal(g.mode, "playing");
  assert.equal(s.credits, 300);
});
test("EMP cannot fire early, clears hostile shots and stuns, bosses can be defeated", () => {
  const s = createSession(),
    g = createRun(s, rng);
  g.enemies = [];
  assert.equal(discharge(g, s, rng), false);
  g.boss = { x: 0.5, y: 0.16, hp: 5, maxHp: 5, t: 0, cool: 60 };
  g.emp = 100;
  g.hostile = [{ x: 0.5, y: 0.2 }];
  assert.equal(discharge(g, s, rng), true);
  assert.equal(g.hostile.length, 0);
  assert.equal(g.emp, 0);
  assert.ok(g.stun > 0);
  assert.equal(g.boss, null);
  assert.equal(g.bossKills, 1);
});
test("shield collision, powerup, genuine gameover credits and per-session isolation", () => {
  const s = createSession(),
    g = createRun(s, rng);
  g.shield = 50;
  g.powerups = [{ ...g.ship, kind: "repair", t: 0 }];
  step(g, s, 0.016, rng);
  assert.equal(g.shield, 76);
  g.powerups = [{ ...g.ship, kind: "triple", t: 0 }];
  step(g, s, 0.016, rng);
  assert.ok(g.triple > 0);
  g.shield = 10;
  g.score = 1230;
  g.hostile = [{ ...g.ship, vx: 0, vy: 0 }];
  step(g, s, 0.016, rng);
  assert.equal(g.mode, "gameover");
  assert.equal(s.best, 1230);
  assert.equal(s.credits, 123);
  step(g, s, 0.016, rng);
  assert.equal(s.credits, 123);
  assert.equal(createSession().credits, 0);
  assert.equal(createSession().best, 0);
});
