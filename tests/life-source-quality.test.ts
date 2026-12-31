import assert from "node:assert/strict";
import test from "node:test";
import {
  lifeSkills,
  lifeStatusText,
  reconcileLifeFacts,
  skillLevel,
  validLifeCount,
} from "../src/lib/life-rpg.ts";

test("unreadable counts are explicitly unavailable and cannot poison progress or rewards", () => {
  const snapshot = reconcileLifeFacts({
    workouts: NaN,
    bosses: Infinity,
    tasksDone: -8,
    grades: 2,
  });
  const skills = lifeSkills(snapshot.facts, snapshot.stale);
  const strength = skills.find((skill) => skill.id === "strength")!;
  assert.ok(strength.sources.every((source) => source.status === "missing"));
  assert.equal(strength.points, 0);
  assert.equal(strength.share, 0);
  assert.match(lifeStatusText(skills)!, /Mindestwert/);
  assert.equal(skills.find((skill) => skill.id === "mind")?.points, 10);
  assert.equal(validLifeCount(0), 0);
  assert.equal(validLifeCount(1.5), null);
  assert.equal(validLifeCount(Number.MAX_SAFE_INTEGER), null);
  assert.equal(skillLevel(NaN).share, 0);
});

test("temporary read loss retains last confirmed same-session data but is marked stale", () => {
  const first = reconcileLifeFacts({ workouts: 12, bosses: 1 });
  const refresh = reconcileLifeFacts({ workouts: null, bosses: 0 }, first.facts);
  assert.deepEqual([...refresh.stale], ["workouts"]);
  const strength = lifeSkills(refresh.facts, refresh.stale).find(
    (skill) => skill.id === "strength",
  )!;
  assert.deepEqual(
    strength.sources.map(({ label, count, status }) => [label, count, status]),
    [
      ["Trainings", 12, "stale"],
      ["besiegte Bosse", 0, "current"],
    ],
  );
  assert.equal(strength.points, 120);
  const recovered = reconcileLifeFacts({ workouts: 4, bosses: 0 }, refresh.facts);
  assert.equal(recovered.stale.size, 0);
  assert.equal(lifeSkills(recovered.facts).find((skill) => skill.id === "strength")?.points, 40);
});

test("a fresh account snapshot never receives the previous account's counts", () => {
  const first = reconcileLifeFacts({ workouts: 88 });
  assert.equal(first.facts.workouts, 88);
  const other = reconcileLifeFacts({ workouts: null });
  assert.equal(other.facts.workouts, null);
  assert.equal(other.stale.size, 0);
});
