import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
const w1 = "10000000-0000-4000-8000-000000000001";
const w2 = "10000000-0000-4000-8000-000000000002";
const w3 = "10000000-0000-4000-8000-000000000003";
const receipt = "20000000-0000-4000-8000-000000000001";
const receipt2 = "20000000-0000-4000-8000-000000000002";
const exec = (sql) => db.exec(sql);
const query = async (sql) => (await db.query(sql)).rows;
const call = (w, r, n) =>
  query(`SELECT public.settle_verified_season_workout('${w}','${r}',${n}) result`);
const snapshot = () => query("SELECT id,coins FROM public.profiles ORDER BY id");
try {
  await exec(`
  CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  GRANT USAGE ON SCHEMA auth,public TO authenticated,anon,service_role;
  CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id), updated_at timestamptz DEFAULT now(), streak_freezes integer DEFAULT 0);
  CREATE TABLE public.workouts(id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users(id), count integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
  ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, DELETE ON public.workouts TO authenticated;
  GRANT ALL ON public.workouts,public.profiles TO service_role;
  CREATE POLICY workout_own ON public.workouts FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid() AND count BETWEEN 1 AND 1000);
  INSERT INTO auth.users VALUES('${a}'),('${b}'); INSERT INTO public.profiles(id) VALUES('${a}'),('${b}');
  `);
  // The actual repository season/coins migration (not a synthetic award function).
  const migration = new URL(
    "../../../supabase/migrations/20260919121113_e14f13bb-3036-4b24-b9ac-9afa32bdaec7.sql",
    import.meta.url,
  );
  await exec(readFileSync(process.env.ALO_SEASON_SOURCE_FILE ?? migration, "utf8"));
  await exec(readFileSync(new URL("./season_reward_candidate.sql", import.meta.url), "utf8"));
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [a]);
  await exec("SET ROLE authenticated");
  await exec(
    `INSERT INTO public.workouts(id,user_id,count) VALUES('${w1}','${a}',1000),('${w2}','${a}',20)`,
  );
  await assert.rejects(() => call(w1, receipt, 1000), /permission denied/);
  await assert.rejects(
    () => query("SELECT * FROM alo_reward_private.season_workout_receipts"),
    /permission denied/,
  );
  await exec("RESET ROLE");
  assert.deepEqual(await snapshot(), [
    { id: a, coins: 0 },
    { id: b, coins: 0 },
  ]);
  assert.equal((await query("SELECT * FROM public.season_scores")).length, 0);
  await exec("SET ROLE service_role");
  await assert.rejects(() => call(w2, receipt, 500), /does not match/);
  assert.deepEqual(await call(w2, receipt, 20), [
    { result: { awarded: true, points: 20, coins: 4 } },
  ]);
  assert.equal((await call(w2, receipt, 20))[0].result.awarded, false);
  assert.equal((await call(w1, receipt, 1000))[0].result.awarded, false);
  await exec("RESET ROLE");
  assert.deepEqual(await snapshot(), [
    { id: a, coins: 4 },
    { id: b, coins: 0 },
  ]);
  await exec("SET ROLE authenticated");
  await exec(
    `DELETE FROM public.workouts WHERE id='${w2}'; INSERT INTO public.workouts(id,user_id,count) VALUES('${w3}','${a}',20)`,
  );
  await assert.rejects(
    () => exec(`INSERT INTO public.workouts(id,user_id,count) VALUES('${w2}','${b}',20)`),
    /row-level security/,
  );
  await exec("RESET ROLE");
  await exec("SET ROLE service_role");
  assert.equal((await call(w3, receipt, 20))[0].result.awarded, false);
  assert.equal((await call(w3, receipt2, 20))[0].result.awarded, true);
  await exec("RESET ROLE");
  assert.deepEqual(await snapshot(), [
    { id: a, coins: 8 },
    { id: b, coins: 0 },
  ]);
  assert.deepEqual(await query("SELECT points FROM public.season_scores"), [{ points: 40 }]);
  assert.deepEqual(
    await query("SELECT count(*)::int AS count FROM alo_reward_private.season_workout_receipts"),
    [{ count: 2 }],
  );
  console.log(
    "PASS: actual season trigger detached; personal logs retained; role/RLS gate; exact count; duplicate workout/receipt and delete/recreate protected; other user's wallet untouched.",
  );
} finally {
  await db.close();
}
