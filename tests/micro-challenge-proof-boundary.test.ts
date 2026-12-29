import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("inactive micro-challenge RPC preserves personal progress without unverified XP", async () => {
  const db = new PGlite();
  const me = "00000000-0000-4000-8000-000000000001";
  const other = "00000000-0000-4000-8000-000000000002";
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.uid',true),'')::uuid$$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('is_anonymous',current_setting('app.guest',true)='true')$$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      INSERT INTO auth.users VALUES ('${me}'), ('${other}');
      CREATE TABLE public.profiles(id uuid PRIMARY KEY, xp integer, level integer, updated_at timestamptz);
      INSERT INTO public.profiles VALUES ('${me}', 100, 2, now()), ('${other}', 200, 3, now());
      CREATE TABLE public.workouts(user_id uuid, exercise_id text, count integer, duration_ms integer, created_at timestamptz);
      INSERT INTO public.workouts VALUES ('${me}', 'pushup', 999, 1000, now()), ('${other}', 'pushup', 500, 1000, now());
    `);
    const source = readFileSync(
      "supabase/migrations/20261030100000_friend_codes_postfach.sql",
      "utf8",
    );
    const start = source.indexOf("CREATE OR REPLACE FUNCTION public.is_registered_user()");
    const end = source.indexOf("-- Random 8-character code", start);
    assert.ok(start >= 0 && end > start);
    await db.exec(source.slice(start, end));
    const draft = readFileSync("docs/security/alo-2027/draft.sql", "utf8");
    const member = draft.indexOf("CREATE FUNCTION public.alo_member()");
    const next = draft.indexOf("CREATE FUNCTION public.alo_name", member);
    const micro = draft.indexOf("CREATE TABLE public.micro_challenge_days");
    const nextSection = draft.indexOf("-- ALO-165", micro);
    assert.ok(member >= 0 && next > member && micro >= 0 && nextSection > micro);
    await db.exec(draft.slice(member, next));
    await db.exec(draft.slice(micro, nextSection));
    await db.exec(
      "REVOKE ALL ON FUNCTION public.micro_challenge_sync(text,integer) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.micro_challenge_sync(text,integer) TO authenticated",
    );
    const login = async (id: string, guest = false, role = "authenticated") =>
      db.exec(`RESET ROLE; SET app.uid='${id}'; SET app.guest='${guest}'; SET ROLE ${role}`);
    const snapshot = () =>
      db.query("SELECT id,xp,level,updated_at FROM public.profiles ORDER BY id");
    const before = (await snapshot()).rows;
    await login(me);
    const run = async () =>
      (
        await db.query<{
          state: {
            done: number;
            target: number;
            awarded: boolean;
            verified: boolean;
            bonus_available: boolean;
          };
        }>("SELECT public.micro_challenge_sync('reps',20) AS state")
      ).rows[0].state;
    for (let i = 0; i < 3; i++)
      assert.deepEqual(await run(), {
        done: 999,
        unit: "reps",
        target: 20,
        awarded: false,
        verified: false,
        bonus_available: false,
      });
    await login(other);
    assert.equal((await run()).done, 500);
    await login(me, true);
    await assert.rejects(run());
    await login("", false, "anon");
    await assert.rejects(run());
    await db.exec("RESET ROLE");
    assert.deepEqual((await snapshot()).rows, before);
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM public.micro_challenge_days WHERE awarded_at IS NOT NULL",
        )
      ).rows[0].n,
      0,
    );
  } finally {
    await db.close();
  }
});
