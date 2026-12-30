import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const sql = readFileSync(
  new URL("../docs/security/supabase-cutover/personal-best.sql", import.meta.url),
  "utf8",
);
const owner = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";

test("independent Supabase personal best requires a saved personal workout and preserves balances", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
          SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
          SELECT COALESCE(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
        CREATE TABLE public.profiles(id uuid PRIMARY KEY, personal_bests jsonb, xp integer, coins integer);
        CREATE TABLE public.workouts(user_id uuid, exercise_id text, count integer);
        INSERT INTO public.profiles VALUES
          ('${owner}', '{"old":90,"cali_tuck_planche":10}', 72, 4),
          ('${other}', '{"cali_tuck_planche":30}', 100, 8);
        INSERT INTO public.workouts VALUES
          ('${owner}', 'cali_tuck_planche', 12), ('${owner}', 'cali_tuck_planche', 15),
          ('${other}', 'cali_tuck_planche', 99), ('${other}', 'secret', 80);
      `);
    await db.exec(sql);
    const invoke = async (id: string | null, exercise: string, count: number | null) =>
      db.query("SELECT public.update_personal_best($1,$2,$3)", [id, exercise, count]);
    await db.exec("SET ROLE anon");
    await assert.rejects(invoke(owner, "cali_tuck_planche", 15));
    await db.exec("RESET ROLE; SET ROLE authenticated");
    await assert.rejects(invoke(owner, "cali_tuck_planche", 15));
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [owner]);
    await assert.rejects(invoke(other, "cali_tuck_planche", 15));
    await assert.rejects(invoke(null, "cali_tuck_planche", 15));
    await assert.rejects(invoke(owner, "cali_tuck_planche", 99));
    await assert.rejects(invoke(owner, "secret", 80));
    await assert.rejects(invoke(owner, "cali_tuck_planche", null));
    await assert.rejects(invoke(owner, "cali_tuck_planche", 0));
    await db.query("SELECT set_config('request.jwt.claims',$1,false)", ['{"is_anonymous":true}']);
    await assert.rejects(invoke(owner, "cali_tuck_planche", 15));
    await db.query("SELECT set_config('request.jwt.claims',$1,false)", ['{"is_anonymous":false}']);
    await invoke(owner, "cali_tuck_planche", 12);
    await invoke(owner, "cali_tuck_planche", 15);
    await assert.rejects(
      db.query("UPDATE public.profiles SET personal_bests='{}' WHERE id=$1", [owner]),
    );
    await db.exec("RESET ROLE");
    const { rows } = await db.query("SELECT * FROM public.profiles ORDER BY id");
    assert.deepEqual(rows, [
      { id: owner, personal_bests: { old: 90, cali_tuck_planche: 15 }, xp: 72, coins: 4 },
      { id: other, personal_bests: { cali_tuck_planche: 30 }, xp: 100, coins: 8 },
    ]);
  } finally {
    await db.close();
  }
});
