import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const original = readFileSync(new URL("./original.sql", import.meta.url), "utf8");
const candidate = readFileSync(new URL("./challenge_days_candidate.sql", import.meta.url), "utf8");
const pg = new PGlite(), user="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", other="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const run = q => pg.exec(q);
const row = async q => (await pg.query(q)).rows[0];
async function workout(id,day,count=10) {
  await run(`INSERT INTO workouts(user_id,created_at,count,exercise_id,duration_ms) VALUES ('${id}','${day}',${count},'pushup',1000)`);
}
async function progress(id,challenge,period="2026-12-21") {
  return row(`SELECT progress,completed_at IS NOT NULL AS completed FROM user_challenges WHERE user_id='${id}' AND challenge_id='${challenge}' AND period_start='${period}'`);
}
async function xp(id){return (await row(`SELECT xp FROM profiles WHERE id='${id}'`)).xp;}
try {
  await run(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE public.workouts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid,
       created_at timestamptz, count int, exercise_id text, duration_ms int);
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, best_count int DEFAULT 0, xp int DEFAULT 0,
      level int DEFAULT 1, updated_at timestamptz DEFAULT now());
    CREATE FUNCTION public.calc_level(xp int) RETURNS int LANGUAGE sql IMMUTABLE AS $$SELECT 1+xp/100$$;
    CREATE TABLE public.challenges(id text PRIMARY KEY, active bool, exercise_id text, period text, goal_type text, goal_value int, xp_reward int);
    CREATE TABLE public.user_challenges(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid,
      challenge_id text, period_start date, progress int, completed_at timestamptz, updated_at timestamptz DEFAULT now(),
      UNIQUE(user_id,challenge_id,period_start));
    INSERT INTO profiles(id,xp) VALUES ('${user}',100),('${other}',200);
    INSERT INTO challenges VALUES ('weekly_5_days',true,NULL,'weekly','sessions',5,250),
      ('daily_3_sessions',true,NULL,'daily','sessions',3,40);
  `);
  await run(original);
  await run("REVOKE ALL ON FUNCTION public.on_workout_progress_challenges() FROM PUBLIC, anon, authenticated; CREATE TRIGGER on_workout_progress_challenges AFTER INSERT ON workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_progress_challenges();");
  for(let i=0;i<5;i++) await workout(user,"2026-12-21T12:00:00Z");
  assert.deepEqual(await progress(user,"weekly_5_days"),{progress:5,completed:true});
  assert.equal(await xp(user),390);
  console.log("Original: five sessions in one day falsely complete five-day goal.");
  // Fixture reset only, NOT part of candidate.
  await run(`TRUNCATE workouts,user_challenges; UPDATE profiles SET xp=100 WHERE id='${user}';`);
  await run(candidate);
  for(let i=0;i<5;i++) await workout(user,"2026-12-21T12:00:00Z");
  assert.deepEqual(await progress(user,"weekly_5_days"),{progress:1,completed:false});
  assert.deepEqual(await progress(user,"daily_3_sessions"),{progress:3,completed:true});
  assert.equal(await xp(user),140);
  // Two local dates can still be same UTC date; personal rule follows existing UTC period.
  await workout(user,"2026-12-22T00:30:00+02:00");
  assert.equal((await progress(user,"weekly_5_days")).progress,1);
  await workout(other,"2026-12-22T12:00:00Z");
  assert.equal((await progress(user,"weekly_5_days")).progress,1);
  for(let day=22;day<=25;day++) await workout(user,`2026-12-${day}T12:00:00Z`);
  assert.deepEqual(await progress(user,"weekly_5_days"),{progress:5,completed:true});
  assert.equal(await xp(user),390);
  assert.equal(await xp(other),200);
  await workout(user,"2026-12-26T12:00:00Z");
  assert.equal(await xp(user),390);
  await workout(user,"2026-12-28T12:00:00Z");
  assert.deepEqual(await progress(user,"weekly_5_days","2026-12-28"),{progress:1,completed:false});
  console.log("Candidate: distinct UTC dates, legitimate daily sessions, account separation, one payout and next period.");
  // Legacy overcount is recalculated only on a new log in that incomplete period.
  await run(`UPDATE user_challenges SET progress=4 WHERE user_id='${other}' AND challenge_id='weekly_5_days';`);
  await workout(other,"2026-12-22T13:00:00Z");
  assert.deepEqual(await progress(other,"weekly_5_days"),{progress:1,completed:false});
  assert.equal(await xp(other),200);
  assert.deepEqual(await progress(user,"weekly_5_days"),{progress:5,completed:true});
  console.log("Incomplete legacy overcount corrects on next log; completed history unchanged.");
  await run(candidate);
  assert.equal(await xp(user),390);
  assert.equal((await row("SELECT has_function_privilege('authenticated','public.on_workout_progress_challenges()','EXECUTE') AS allowed")).allowed,false);
  await run(original.replace("IF _delta <= 0 THEN CONTINUE; END IF;","IF _delta <= 0 THEN CONTINUE; END IF; -- alternate body"));
  // CREATE OR REPLACE retains previous grants. Mismatched source must not be overwritten.
  await assert.rejects(run(candidate),/Unexpected workout challenge function definition/);
  await run("ROLLBACK");
  assert.ok((await row("SELECT prosrc FROM pg_proc WHERE oid='public.on_workout_progress_challenges()'::regprocedure")).prosrc.includes("alternate body"));
  assert.equal(await xp(user),390);
  console.log("Unexpected function refuses change; balances and grants remain intact.");
} finally { await pg.close(); }
