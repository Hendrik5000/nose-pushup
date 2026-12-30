import assert from "node:assert/strict";
import { test } from "node:test";
import {
  caliGoal,
  changeRest,
  openedSkill,
  REST_MAX,
  REST_MIN,
  secondsSince,
  secondsUntil,
} from "../src/lib/cali-clock";
import { allSkills, getSkillStatus } from "../src/lib/calisthenics";

const skill = (id: string) => allSkills().find((entry) => entry.id === id)!;

test("held and left seconds come from the clock, not from counted ticks", () => {
  assert.equal(secondsSince(1_000, 1_999), 0);
  // The phone was locked for two minutes: not one tick, but two minutes of time.
  assert.equal(secondsSince(1_000, 121_000), 120);
  assert.equal(secondsSince(5_000, 1_000), 0);
  assert.equal(secondsUntil(5_000, 1), 5);
  assert.equal(secondsUntil(5_000, 4_999), 1);
  assert.equal(secondsUntil(5_000, 60_000), 0);
});

test("a pause changes its length and what is left of it, within its limits", () => {
  const rest = { length: 90, end: 90_000 };
  assert.deepEqual(changeRest(rest, 15, 0), { length: 105, end: 105_000 });
  assert.deepEqual(changeRest(rest, -15, 0), { length: 75, end: 75_000 });
  assert.equal(changeRest(rest, -15, 80_000).end, 80_000, "never over in the past");
  assert.deepEqual(changeRest({ length: REST_MIN, end: 9 }, -15, 0), { length: REST_MIN, end: 9 });
  assert.equal(changeRest({ length: REST_MAX, end: 9 }, 15, 0).length, REST_MAX);
});

test("the goal is first the next skill, then mastering this one, then nothing", () => {
  const lean = skill("cali_planche_lean");
  assert.equal(caliGoal(lean, null), null, "unknown best value: no promise");
  assert.deepEqual(caliGoal(lean, 0), { count: 15, opens: skill("cali_pseudo_pushup") });
  assert.deepEqual(caliGoal(lean, 15), { count: 30, opens: null });
  assert.equal(caliGoal(lean, 30), null);
});

test("a skill is announced as opened exactly when it was closed before and is open now", () => {
  for (const next of allSkills()) {
    if (!next.prerequisite) continue;
    const before = skill(next.prerequisite);
    for (const best of [0, next.unlock_threshold - 1, next.unlock_threshold])
      for (const count of [1, next.unlock_threshold - 1, next.unlock_threshold, 99]) {
        const was = getSkillStatus({ [before.id]: best }, next) === "locked";
        const now = getSkillStatus({ [before.id]: Math.max(best, count) }, next) === "locked";
        assert.equal(openedSkill(before, best, count)?.id === next.id, was && !now, next.id);
      }
  }
  assert.equal(openedSkill(skill("cali_planche_lean"), null, 99), null);
});
