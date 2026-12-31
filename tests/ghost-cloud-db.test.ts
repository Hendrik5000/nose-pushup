import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Ghost Mode only stores immutable private timings from an owned saved workout", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  const w1 = "00000000-0000-4000-8000-000000000011";
  const w2 = "00000000-0000-4000-8000-000000000012";
  const w3 = "00000000-0000-4000-8000-000000000013";
  const w4 = "00000000-0000-4000-8000-000000000014";
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; grant usage on schema auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      create table public.exercises(id text primary key, unit text not null);
      insert into public.exercises values ('pushup','reps'),('plank','seconds');
      create table public.workouts(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,
        exercise_id text not null references public.exercises(id), count integer not null,
        duration_ms bigint not null, created_at timestamptz not null default now());
      insert into public.workouts(id,user_id,exercise_id,count,duration_ms) values
        ('${w1}','${a}','pushup',3,5000),('${w2}','${a}','pushup',3,4000),
        ('${w3}','${b}','pushup',4,6000),('${w4}','${a}','plank',3,3000);
    `);
    const registered = await readFile(
      new URL("../supabase/migrations/20261030100000_friend_codes_postfach.sql", import.meta.url),
      "utf8",
    );
    const start = registered.indexOf("CREATE OR REPLACE FUNCTION public.is_registered_user()");
    const end = registered.indexOf("-- Random 8-character code", start);
    assert.ok(start >= 0 && end > start);
    await db.exec(registered.slice(start, end));
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/20261231071000_workout_ghost_account.sql", import.meta.url),
        "utf8",
      ),
    );
    const owner = (id: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const put = async (id: string, workout: string, marks: number[]) =>
      (
        await db.query<{ saved: boolean }>(
          "select public.alo_workout_ghost_save_for_owner($1,$2,$3) as saved",
          [id, workout, marks],
        )
      ).rows[0].saved;
    const best = async (id: string, exercise = "pushup") =>
      (
        await db.query<{ ghost: { workoutId: string; marks: number[] } | null }>(
          "select public.alo_workout_ghost_best_for_owner($1,$2) as ghost",
          [id, exercise],
        )
      ).rows[0].ghost;
    await owner(a);
    assert.equal(await best(a), null);
    assert.equal(await put(a, w1, [1000, 2000, 4500]), true);
    assert.equal(await put(a, w1, [1000, 2000, 4500]), true);
    assert.equal(await put(a, w1, [500, 1500, 3000]), false);
    assert.equal(await put(a, w2, [1000, 2000, 3900]), true);
    assert.equal((await best(a))?.workoutId, w2);
    assert.equal(await put(a, w3, [1000, 2000, 3000, 4000]), false);
    assert.equal(await put(a, w4, [500, 1000, 2000]), false);
    assert.equal(await put(a, w2, [500, 1000, 4500]), false);
    await assert.rejects(put(a, w2, [1000, 900, 1200]));
    await assert.rejects(db.query("select * from alo_workout_ghost_private.sets"));
    await owner(b);
    assert.equal(await best(b), null);
    await assert.rejects(best(a));
    await assert.rejects(put(a, w2, [1, 2, 3]));
    assert.equal(await put(b, w3, [1000, 2000, 3000, 4000]), true);
    assert.equal((await best(b))?.workoutId, w3);
    await owner(a, true);
    await assert.rejects(best(a));
    await db.exec("reset role; set role anon");
    await assert.rejects(best(a));
    await db.exec("reset role; set role service_role");
    await assert.rejects(best(a));
    await db.exec("reset role");
    // Editing the best workout makes it ineligible; removing that workout cascades only its ghost.
    await db.query("update public.workouts set count=2 where id=$1", [w2]);
    await owner(a);
    assert.equal((await best(a))?.workoutId, w1);
    await db.exec("reset role");
    await db.query("delete from public.workouts where id=$1", [w1]);
    await owner(a);
    assert.equal(await best(a), null);
    await db.exec("reset role");
    await db.query("delete from auth.users where id=$1", [a]);
    assert.deepEqual(
      (await db.query("select workout_id from alo_workout_ghost_private.sets")).rows,
      [{ workout_id: w3 }],
    );
  } finally {
    await db.close();
  }
});
