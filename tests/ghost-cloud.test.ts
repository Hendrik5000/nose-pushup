import assert from "node:assert/strict";
import test from "node:test";
import {
  asGhostCloudClient,
  cloudGhost,
  ghostAt,
  isGhost,
  markRep,
  uploadGhost,
} from "../src/lib/ghost.ts";

const value = {
  date: "2026-12-30T12:00:00Z",
  marks: [1000, 2000],
  workoutId: "00000000-0000-4000-8000-000000000011",
};

test("personal cloud ghost uses only the captured owner and verified workout ID", async () => {
  const calls: unknown[] = [];
  const client = asGhostCloudClient({
    rpc: async (name: string, args: unknown) => {
      calls.push([name, args]);
      return { data: name.includes("save") ? true : value, error: null };
    },
  });
  assert.equal(await uploadGhost(client, "a", value, () => true), true);
  assert.deepEqual(await cloudGhost(client, "a", "pushup", () => true), value);
  assert.equal(
    await uploadGhost(client, "a", { ...value, workoutId: undefined }, () => true),
    false,
  );
  assert.equal(await cloudGhost(client, "a", "pushup", () => false), undefined);
  assert.deepEqual(calls, [
    [
      "alo_workout_ghost_save_for_owner",
      { p_expected_user: "a", p_workout_id: value.workoutId, p_marks: value.marks },
    ],
    ["alo_workout_ghost_best_for_owner", { p_expected_user: "a", p_exercise_id: "pushup" }],
  ]);
});
test("a stale account or malformed ghost cannot become a race opponent", async () => {
  let current = true;
  const client = asGhostCloudClient({
    rpc: async () => {
      current = false;
      return { data: value, error: null };
    },
  });
  assert.equal(await cloudGhost(client, "a", "pushup", () => current), undefined);
  const malformed = asGhostCloudClient({
    rpc: async () => ({ data: { ...value, marks: [2000, 1000] }, error: null }),
  });
  assert.equal(await cloudGhost(malformed, "a", "pushup", () => true), undefined);
  assert.equal(ghostAt(value, -100), 0);
  assert.equal(ghostAt(value, NaN), 0);
  assert.deepEqual(markRep(value.marks, NaN, 4000), value.marks);
  assert.ok(!isGhost({ ...value, marks: [1000, Infinity] }));
});
