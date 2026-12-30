import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { stripTypeScriptTypes } from "node:module";
import {
  searchWorkouts,
  workoutDays,
  workoutWeek,
  workoutWeeksBack,
} from "../src/lib/workout-log.ts";

const hook = readFileSync("src/components/training/use-workout-removal.ts", "utf8");
const history = readFileSync("src/components/WorkoutHistory.tsx", "utf8");
const log = readFileSync("src/components/training/WorkoutLog.tsx", "utf8");
const start = hook.indexOf("  const removeWorkout = async");
const end = hook.indexOf("  return { removing", start);
const deleteSource = stripTypeScriptTypes(hook.slice(start, end));
const target = { id: "workout-a" };

type Row = { id: string };
type FixtureOptions = {
  ownerBefore?: string;
  ownerAfter?: string;
  data?: Row[] | null;
  error?: unknown;
  switchScope?: boolean;
};

function fixture(options: FixtureOptions = {}) {
  const values = {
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
  const lock = { current: false };
  const handler = runInNewContext(deleteSource + "\nremoveWorkout;", {
    userId: "owner-a",
    rows,
    lock,
    scope,
    setRemoving: () => {},
    setMessage: (value: string) => statuses.push(value),
    onRemoved: (id: string) => {
      rows = rows.filter((row) => row.id !== id);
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
  return { handler, writes, filters, statuses, lock, rows: () => rows };
}

test("a deletion is asked for first, and neither an unknown row nor a second tap reaches storage", async () => {
  // The bin only opens the question; the one call that deletes sits on its second button.
  assert.match(log, /onClick=\{\(\) => setAsking\(asking === row\.id \? null : row\.id\)\}/);
  assert.equal(log.match(/onRemove\(row\.id\)/g)?.length, 1);
  assert.match(log, /<Ask[\s\S]*?onRemove=\{\(\) => void onRemove\(row\.id\)/);
  assert.match(log, /Für immer löschen\?/);
  const f = fixture();
  await f.handler("not-loaded");
  f.lock.current = true;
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

test("a long history opens with its last days and names every exercise", () => {
  assert.match(history, /loadWorkoutHistory\(/);
  assert.match(log, /days\.slice\(0, shown\)/);
  assert.match(log, /Frühere Tage zeigen/);
  assert.match(log, /historyExercise\(row\.exercise_id\)/);
});

test("search filters the loaded sessions by accent-insensitive exercise and local date", () => {
  const rows = [
    { id: "a", exercise_id: "pushup", created_at: "2026-12-25T12:00:00" },
    { id: "b", exercise_id: "plank", created_at: "2026-12-23T12:00:00" },
  ];
  const ids = (query: string) => searchWorkouts(rows, query).map((row) => row.id);
  assert.deepEqual(ids("liegestutze 25.12"), ["a"]);
  assert.deepEqual(ids("LIEGESTÜTZE"), ["a"]);
  assert.deepEqual(ids("plank 25.12"), []);
  assert.deepEqual(ids("mittwoch"), ["b"]);
  assert.deepEqual(ids(" "), ["a", "b"]);
  assert.match(history, /Keine passenden Einheiten in den geladenen Trainings/);
  assert.match(history, /Filter zurücksetzen/);
});

test("workouts stand under their local day, newest first, and a broken date is left out", () => {
  const days = workoutDays([
    { id: "a", exercise_id: "pushup", created_at: "2026-12-23T08:00:00" },
    { id: "b", exercise_id: "plank", created_at: "2026-12-25T07:00:00" },
    { id: "c", exercise_id: "plank", created_at: "2026-12-23T18:00:00" },
    { id: "d", exercise_id: "plank", created_at: "nothing" },
  ]);
  assert.deepEqual(
    days.map(({ day, rows }) => [day, rows.map((row) => row.id)]),
    [
      ["2026-12-25", ["b"]],
      ["2026-12-23", ["c", "a"]],
    ],
  );
});

test("a week is seven days up to today, also across a change of the clocks", () => {
  assert.deepEqual(workoutWeek("2026-03-31", 0), [
    "2026-03-25",
    "2026-03-26",
    "2026-03-27",
    "2026-03-28",
    "2026-03-29",
    "2026-03-30",
    "2026-03-31",
  ]);
  assert.equal(workoutWeek("2026-03-31", 1).at(-1), "2026-03-24");
  assert.equal(workoutWeeksBack(undefined, "2026-03-31"), 0);
  assert.equal(workoutWeeksBack("2026-03-25", "2026-03-31"), 0);
  assert.equal(workoutWeeksBack("2026-03-24", "2026-03-31"), 1);
});
