import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/** The current award function alone, taken from its migration. */
function awardFunction() {
  const sql = readFileSync(
    "supabase/migrations/20260705070946_c47c42c5-ecb2-48b1-99bc-eed02cbb7774.sql",
    "utf8",
  );
  const start = sql.indexOf("CREATE OR REPLACE FUNCTION public.on_workout_inserted()");
  const end = "$function$;";
  return sql.slice(start, sql.indexOf(end, start) + end.length);
}

test("isolated PostgreSQL: the draft limits XP for a plank and keeps what is stored", async () => {
  const db = new PGlite();
  const user = crypto.randomUUID();
  const save = (exercise: string, count: number, ms: number) =>
    db.exec(`insert into workouts(user_id, exercise_id, count, duration_ms)
      values ('${user}', '${exercise}', ${count}, ${ms})`);
  const xp = async () => (await db.query<{ xp: number }>("select xp from profiles")).rows[0].xp;
  try {
    await db.exec(`
      create table daily_stats(user_id uuid, day date, total_reps int, sessions int,
        total_duration_ms bigint, updated_at timestamptz, primary key (user_id, day));
      create table profiles(id uuid primary key, xp int default 0, level int,
        current_streak int default 0, longest_streak int default 0, last_workout_date date,
        streak_freezes int default 0, streak_freeze_week date, personal_bests jsonb,
        best_count int default 0, updated_at timestamptz);
      create table workouts(user_id uuid, exercise_id text,
        count int check (count > 0 and count <= 1000),
        duration_ms bigint not null default 0 check (duration_ms >= 0),
        created_at timestamptz default now());
      create function calc_level(_xp int) returns int language sql as $$ select 1 $$;
      insert into profiles(id) values ('${user}');
    `);
    await db.exec(awardFunction());
    await db.exec(`create trigger award after insert on workouts
      for each row execute function on_workout_inserted()`);
    // Without the limit a single entry is worth as many XP as someone likes.
    await save("plank", 1, 5_000_000_000);
    assert.equal(await xp(), 5_000_000);

    await db.exec(readFileSync("docs/security/plank-xp-limit/draft.sql", "utf8"));
    await assert.rejects(save("plank", 1, 3_600_001), { code: "23514" });
    assert.equal(await xp(), 5_000_000);
    await save("plank", 1, 90_000);
    await save("pushup", 10, 7_200_000);
    assert.equal(await xp(), 5_000_000 + 90 + 100);
    assert.equal((await db.query("select * from workouts")).rows.length, 3);
  } finally {
    await db.close();
  }
});
