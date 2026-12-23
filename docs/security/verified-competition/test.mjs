import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
const w1 = "10000000-0000-4000-8000-000000000001";
const w2 = "10000000-0000-4000-8000-000000000002";
const w4 = "10000000-0000-4000-8000-000000000004";
const w3 = "10000000-0000-4000-8000-000000000003";
const receipt = "20000000-0000-4000-8000-000000000001";
const receipt2 = "20000000-0000-4000-8000-000000000002";
const exec = (sql) => db.exec(sql);
const query = async (sql) => (await db.query(sql)).rows;
const call = (r) => query(`SELECT public.settle_recorded_season_workout('${r}') result`);
const receipt3 = "20000000-0000-4000-8000-000000000003";
const issuedAt = new Date().toISOString();
const issue = (r, w, u, n, event, stamp = issuedAt) =>
  exec(
    `INSERT INTO alo_reward_private.activity_evidence(receipt_id,source_namespace,source_event_id,workout_id,user_id,workout_created_at,verified_count) VALUES('${r}','fixture-provider','${event}','${w}','${u}','${stamp}',${n})`,
  );

const snapshot = () => query("SELECT id,coins FROM public.profiles ORDER BY id");
try {
  await exec(`
  CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
  GRANT USAGE ON SCHEMA auth,public TO authenticated,anon,service_role;
  CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id), updated_at timestamptz DEFAULT now(), streak_freezes integer DEFAULT 0,
    xp integer DEFAULT 0, level integer DEFAULT 1, current_streak integer DEFAULT 0,
    longest_streak integer DEFAULT 0, best_count integer DEFAULT 0, last_workout_date date,
    personal_bests jsonb DEFAULT '{}', streak_freeze_week date);
  CREATE TABLE public.workouts(id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users(id), count integer NOT NULL, exercise_id text NOT NULL DEFAULT 'pushup', duration_ms integer NOT NULL DEFAULT 1000, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.daily_stats(user_id uuid REFERENCES auth.users(id), day date, total_reps integer, sessions integer, total_duration_ms integer, updated_at timestamptz DEFAULT now(), PRIMARY KEY(user_id,day));
  CREATE FUNCTION public.calc_level(integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT 1+($1/1000) $$;
  ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, DELETE ON public.workouts TO authenticated;
  GRANT ALL ON public.workouts,public.profiles TO service_role;
  CREATE POLICY workout_own ON public.workouts FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid() AND count BETWEEN 1 AND 1000);
  INSERT INTO auth.users VALUES('${a}'),('${b}'); INSERT INTO public.profiles(id) VALUES('${a}'),('${b}');
  `);
  // Exact original season migration, plus the exact personal workout function.
  await exec(readFileSync(new URL("./actual.sql", import.meta.url), "utf8"));
  const workouts = readFileSync(new URL("./workout-source.sql", import.meta.url), "utf8");
  await exec(workouts.slice(0, workouts.indexOf("-- Ensure trigger exists on workouts")));
  await exec("CREATE TRIGGER on_workout_inserted AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_inserted()");
  await exec(`INSERT INTO public.season_scores(season_id,user_id,points,league)
    SELECT id,'${a}',3100,'elite' FROM public.seasons WHERE active;
    UPDATE public.profiles SET coins=100 WHERE id='${a}'`);
  const historical = await query("SELECT season_id,user_id,points,league FROM public.season_scores");
  const candidate=readFileSync(new URL("./verified_competition_candidate.sql",import.meta.url),"utf8");
  // Unknown trigger state fails closed and leaves the original intact.
  await exec("ALTER TABLE public.workouts DISABLE TRIGGER on_workout_season_points");
  await assert.rejects(()=>exec(candidate),/Unexpected season award trigger/);
  await exec("ROLLBACK; ALTER TABLE public.workouts ENABLE TRIGGER on_workout_season_points");
  // Reject the same handler attached with a different condition and additional trigger.
  await exec("DROP TRIGGER on_workout_season_points ON public.workouts; CREATE TRIGGER on_workout_season_points AFTER INSERT ON public.workouts FOR EACH ROW WHEN (false) EXECUTE FUNCTION public.on_workout_season_points()");
  await assert.rejects(()=>exec(candidate),/Unexpected season award trigger/);
  await exec("ROLLBACK; DROP TRIGGER on_workout_season_points ON public.workouts; CREATE TRIGGER on_workout_season_points AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_season_points()");
  await exec("CREATE TRIGGER unexpected_season_trigger AFTER INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.on_workout_season_points()");
  await assert.rejects(()=>exec(candidate),/Unexpected season award trigger/);
  await exec("ROLLBACK; DROP TRIGGER unexpected_season_trigger ON public.workouts");
  // Simulate broad Supabase-style default grants for newly created objects.
  await exec("ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO service_role,authenticated,anon; ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO service_role,authenticated,anon");
  await exec(candidate);
  assert.deepEqual(await query("SELECT * FROM public.verified_season_scores"),[]);
  assert.deepEqual(await query("SELECT season_id,user_id,points,league FROM public.season_scores"),historical);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [a]);
  await exec("SET ROLE authenticated");
  await exec(
    `INSERT INTO public.workouts(id,user_id,count,created_at) VALUES('${w1}','${a}',1000,'${issuedAt}'),('${w2}','${a}',20,'${issuedAt}'),('${w3}','${a}',21,'${issuedAt}')`,
  );
  await assert.rejects(() => call(receipt), /permission denied/);
  await assert.rejects(() => exec("UPDATE public.verified_season_scores SET points=9999"), /permission denied/);
  await assert.rejects(() => exec(`INSERT INTO public.verified_season_scores(season_id,user_id,points) SELECT id,'${a}',9999 FROM public.seasons`),/permission denied/);
  await assert.rejects(() => issue(receipt, w1, a, 1000, "forged"), /permission denied/);
  await exec("RESET ROLE");
  assert.deepEqual(await snapshot(), [
    { id: a, coins: 100 },
    { id: b, coins: 0 },
  ]);
  assert.deepEqual(await query(`SELECT xp,best_count,current_streak FROM public.profiles WHERE id='${a}'`),[{xp:10410,best_count:1000,current_streak:1}]);
  assert.deepEqual(await query(`SELECT total_reps,sessions FROM public.daily_stats WHERE user_id='${a}'`),[{total_reps:1041,sessions:3}]);
  assert.deepEqual(await query("SELECT * FROM public.verified_season_scores"),[]);
  assert.deepEqual(await query("SELECT season_id,user_id,points,league FROM public.season_scores"),historical);
  await exec("SET ROLE service_role");
  assert.equal((await call(receipt))[0].result.reason, "no_verified_evidence");
  await assert.rejects(() => issue(receipt, w1, a, 1000, "forged"), /permission denied/);
  await assert.rejects(
    () => query(`SELECT public.settle_verified_season_workout('${w1}','${receipt}',1000)`),
    /does not exist/,
  );
  await exec("RESET ROLE");
  await exec("SET ROLE alo_activity_evidence_issuer");
  await issue(receipt, w2, a, 20, "validated-event");
  await issue(receipt2, w3, b, 21, "mismatched-account");
  await assert.rejects(() => issue(receipt3, w1, a, 1000, "validated-event"), /duplicate key/);
  await assert.rejects(() => call(receipt), /permission denied/);
  await assert.rejects(
    () => exec("UPDATE alo_reward_private.activity_evidence SET verified_count=1000"),
    /permission denied/,
  );
  await exec("RESET ROLE");
  await exec("SET ROLE service_role");
  assert.deepEqual(await call(receipt), [{ result: { awarded: true, points: 20, coins: 4 } }]);
  assert.equal((await call(receipt))[0].result.reason, "already_settled");
  assert.deepEqual((await query("SELECT has_table_privilege('service_role','alo_reward_private.season_workout_receipts','UPDATE') AS can_update, has_table_privilege('service_role','alo_reward_private.season_workout_receipts','DELETE') AS can_delete, has_table_privilege('service_role','alo_reward_private.season_workout_receipts','TRUNCATE') AS can_truncate, has_table_privilege('service_role','alo_reward_private.activity_evidence','INSERT') AS can_issue, has_schema_privilege('service_role','alo_reward_private','CREATE') AS can_create"))[0],{can_update:false,can_delete:false,can_truncate:false,can_issue:false,can_create:false});
  await assert.rejects(() => exec("DELETE FROM alo_reward_private.season_workout_receipts"), /permission denied/);
  await assert.rejects(() => exec("UPDATE alo_reward_private.season_workout_receipts SET points=999"), /permission denied/);
  await assert.rejects(() => exec("TRUNCATE alo_reward_private.season_workout_receipts"), /permission denied/);
  assert.equal((await call(receipt2))[0].result.reason, "workout_mismatch");
  assert.equal((await call(receipt3))[0].result.reason, "no_verified_evidence");
  await assert.rejects(
    () => exec("DELETE FROM alo_reward_private.activity_evidence"),
    /permission denied/,
  );
  await exec("RESET ROLE");
  await exec("SET ROLE authenticated");
  await exec(
    `DELETE FROM public.workouts WHERE id='${w2}'; INSERT INTO public.workouts(id,user_id,count,created_at) VALUES('${w2}','${a}',20,'${new Date(Date.parse(issuedAt) + 1000).toISOString()}')`,
  );
  await exec("RESET ROLE");
  await exec("SET ROLE service_role");
  assert.equal((await call(receipt))[0].result.reason, "workout_mismatch");
  await exec("RESET ROLE");
  assert.deepEqual(await snapshot(), [
    { id: a, coins: 104 },
    { id: b, coins: 0 },
  ]);
  assert.deepEqual(await query("SELECT points,league FROM public.verified_season_scores"), [{ points: 20, league: "bronze" }]);
  assert.deepEqual(await query("SELECT season_id,user_id,points,league FROM public.season_scores"),historical);
  // A second account can see only its own score when signed in anonymously.
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[b]);
  await db.query("SELECT set_config('request.jwt.claims',$1,false)",['{"is_anonymous":true}']);
  await exec("SET ROLE authenticated");
  assert.deepEqual(await query("SELECT points FROM public.verified_season_scores"),[]);
  await exec("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claims',$1,false)",['{"is_anonymous":false}']);
  await exec("SET ROLE authenticated");
  assert.deepEqual(await query("SELECT points FROM public.verified_season_scores"),[{points:20}]);
  await assert.rejects(()=>query("SELECT * FROM alo_reward_private.activity_evidence"),/permission denied/);
  await assert.rejects(()=>query("SELECT * FROM alo_reward_private.season_workout_receipts"),/permission denied/);
  await exec("RESET ROLE");
  console.log(
    "PASS: personal data/history intact; no verified rank without evidence; explicit receipt ACL overrides broad simulated defaults; replay, ownership, guest, and three unexpected trigger states guarded.",
  );
} finally {
  await db.close();
}
