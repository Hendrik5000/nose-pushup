import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { stripTypeScriptTypes } from "node:module";

const source = readFileSync("src/routes/_authenticated/profile-page-impl.tsx", "utf8");
const start = source.indexOf("  const deleteWorkout = async");
const end = source.indexOf("  const signOut = async", start);
const deleteSource = stripTypeScriptTypes(source.slice(start, end));
const target = { id: "workout-a" };

type Row = { id: string };
type FixtureOptions = {
  confirm?: boolean;
  ownerBefore?: string;
  ownerAfter?: string;
  data?: Row[] | null;
  error?: unknown;
  switchScope?: boolean;
};

function fixture(options: FixtureOptions = {}) {
  const values = {
    confirm: true,
    ownerBefore: "owner-a",
    ownerAfter: "owner-a",
    data: [target],
    error: null,
    ...options,
  };
  let reads = 0;
  let rows = [target, { id: "workout-b" }];
  const scope = { current: 1 };
  const writes: string[] = [];
  const statuses: (string | null)[] = [];
  const filters: [string, string][] = [];
  const query = {
    delete() {
      writes.push("delete");
      return query;
    },
    eq(key: string, value: string) {
      filters.push([key, value]);
      return query;
    },
    async select() {
      if (values.switchScope) scope.current += 1;
      return { data: values.data, error: values.error };
    },
  };
  const handler = runInNewContext(deleteSource + "\ndeleteWorkout;", {
    profile: { id: "owner-a" },
    workouts: rows,
    workoutsLoading: false,
    workoutsError: false,
    workoutDeleteLock: { current: false },
    workoutScope: scope,
    window: { confirm: () => values.confirm },
    setDeletingWorkout: () => {},
    setWorkoutDeleteMessage: (value: string | null) => statuses.push(value),
    setWorkouts: (apply: (current: Row[]) => Row[]) => {
      rows = apply(rows);
    },
    supabase: {
      auth: {
        getUser: async () => ({
          data: { user: { id: ++reads === 1 ? values.ownerBefore : values.ownerAfter } },
        }),
      },
      from: (table: string) => {
        assert.equal(table, "workouts");
        return query;
      },
    },
  }) as (id: string) => Promise<void>;
  return { handler, writes, filters, statuses, rows: () => rows };
}

test("cancelled deletion never touches storage", async () => {
  const f = fixture({ confirm: false });
  await f.handler(target.id);
  assert.equal(f.writes.length, 0);
  assert.equal(f.rows().length, 2);
});

test("only owner-bound confirmed matching deletion removes a row", async () => {
  const f = fixture();
  await f.handler(target.id);
  assert.deepEqual(f.filters, [
    ["id", target.id],
    ["user_id", "owner-a"],
  ]);
  assert.equal(f.rows().length, 1);
  assert.equal(f.rows()[0].id, "workout-b");
  assert.equal(f.statuses.at(-1), "Training gelöscht.");
});

test("refusal or zero rows retain history", async () => {
  for (const options of [
    { data: [], error: null },
    { data: null, error: {} },
    { data: [{ id: "different" }] },
  ]) {
    const f = fixture(options);
    await f.handler(target.id);
    assert.equal(f.rows().length, 2);
    assert.match(f.statuses.at(-1) ?? "", /nicht bestätigt/);
  }
});

test("changed account or scope does not apply stale result", async () => {
  for (const options of [
    { ownerBefore: "other" },
    { ownerAfter: "other" },
    { switchScope: true },
  ]) {
    const f = fixture(options);
    await f.handler(target.id);
    assert.equal(f.rows().length, 2);
    if (options.ownerBefore) assert.equal(f.writes.length, 0);
  }
});

test("recent history has a bounded expansion and exercise names", () => {
  assert.match(source, /\.eq\("user_id", auth\.user\.id\)\s*\.order\("created_at"/);
  assert.match(source, /filtered\.slice\(0, props\.showAllWorkouts \? 20 : 8\)/);
  assert.match(source, /aria-expanded=\{props\.showAllWorkouts\}/);
  assert.match(source, /historyExercise\(workout\.exercise_id\)\?\.name/);
});

test("search filters the loaded sessions by accent-insensitive exercise and local date", () => {
  const start = source.indexOf("function normalizedWorkoutSearch(");
  const end = source.indexOf("function SettingsCategoryContent(", start);
  const filter = runInNewContext(
    stripTypeScriptTypes(source.slice(start, end)) + "\nfilterRecentWorkouts;",
    {
      historyExercise: (exerciseId: string) => ({
        name: exerciseId === "1" ? "Körperübung" : "Laufen",
      }),
    },
  );
  const rows = [
    { id: "a", exercise_id: "1", created_at: "2026-12-25T12:00:00" },
    { id: "b", exercise_id: "2", created_at: "2026-12-23T12:00:00" },
  ];
  assert.equal(filter(rows, "korperubung 25.12").length, 1);
  assert.equal(filter(rows, "korperubung 25.12")[0].id, "a");
  assert.equal(filter(rows, "laufen 25.12").length, 0);
  assert.equal(filter(rows, " ").length, 2);
  assert.match(source, /Keine passenden Einheiten in den geladenen Trainings/);
});
