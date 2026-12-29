import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const original = readFileSync(
  new URL("../docs/security/supabase-cutover/original-achievement.sql", import.meta.url),
  "utf8",
);
const once = readFileSync(
  new URL("../docs/security/supabase-cutover/achievement-once.sql", import.meta.url),
  "utf8",
);
const projection = readFileSync(
  new URL("../docs/security/supabase-cutover/rank-projection.sql", import.meta.url),
  "utf8",
);
const user = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("isolated cutover preserves ranking and applies the exact achievement guard", async () => {
  const db = new PGlite();
  const sql = (q: string) => db.exec(q);
  const rows = async (q: string) => (await db.query(q)).rows;
  try {
    await sql(`
      CREATE SCHEMA auth;
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('fixture.uid', true),'')::uuid
      $$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
        SELECT coalesce(nullif(current_setting('fixture.claims', true), ''), '{}')::jsonb
      $$;
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO PUBLIC;
      CREATE TABLE public.profiles (
        id uuid PRIMARY KEY, display_name text, avatar_url text,
        xp integer NOT NULL DEFAULT 0, level integer NOT NULL DEFAULT 1,
        current_streak integer NOT NULL DEFAULT 0, longest_streak integer NOT NULL DEFAULT 0,
        best_count integer NOT NULL DEFAULT 0, battle_wins integer NOT NULL DEFAULT 0,
        battle_losses integer NOT NULL DEFAULT 0, battle_rating integer NOT NULL DEFAULT 0,
        personal_bests jsonb DEFAULT '{}', weight_kg numeric, updated_at timestamptz DEFAULT now()
      );
      ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
      CREATE POLICY own_profile ON public.profiles FOR SELECT TO authenticated USING(id=auth.uid());
      GRANT SELECT ON public.profiles TO authenticated;
      CREATE VIEW public.public_profiles AS SELECT id,display_name,avatar_url,level,xp,current_streak,
        longest_streak,best_count,battle_wins,battle_losses,battle_rating FROM public.profiles;
      GRANT SELECT ON public.public_profiles TO anon,authenticated,service_role;
      CREATE FUNCTION public.calc_level(xp integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$SELECT 1+xp/100$$;
      CREATE TABLE public.achievements(id text PRIMARY KEY,condition_type text,condition_value integer,
        xp_reward integer,sort_order integer);
      CREATE TABLE public.user_achievements(user_id uuid,achievement_id text,unlocked_at timestamptz,
        PRIMARY KEY(user_id,achievement_id));
      CREATE TABLE public.daily_stats(user_id uuid,total_reps integer);
      CREATE TABLE public.runs(user_id uuid);
      CREATE TABLE public.friendships(requester_id uuid,addressee_id uuid,status text);
      CREATE TABLE public.user_challenges(user_id uuid,completed_at timestamptz);
      CREATE TABLE public.battles(winner_id uuid,status text,is_bot boolean,host_id uuid,guest_id uuid);
      INSERT INTO public.profiles(id,display_name,xp,weight_kg) VALUES
        ('${user}','Fixture A',100,55),('${other}','Fixture B',300,77);
      INSERT INTO public.achievements VALUES ('ten','total_reps',10,25,1),('rival','nemesis',2,50,2);
      INSERT INTO public.daily_stats VALUES ('${user}',15),('${other}',100);
      CREATE FUNCTION public.fixture_competing_insert() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF pg_trigger_depth() = 1 AND current_setting('fixture.race',true) = 'on' THEN
          INSERT INTO public.user_achievements VALUES(NEW.user_id,NEW.achievement_id,NEW.unlocked_at);
          UPDATE public.profiles SET xp=xp+(SELECT xp_reward FROM public.achievements WHERE id=NEW.achievement_id)
            WHERE id=NEW.user_id;
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fixture_competing_insert BEFORE INSERT ON public.user_achievements
        FOR EACH ROW EXECUTE FUNCTION public.fixture_competing_insert();
      SELECT set_config('fixture.uid','${user}',false),set_config('fixture.claims','{"is_anonymous":false}',false),
        set_config('fixture.race','on',false);
    `);
    await sql(original);
    await sql(
      "REVOKE ALL ON FUNCTION public.check_achievements(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.check_achievements(uuid) TO authenticated;",
    );
    await sql(once);
    await sql(projection);
    assert.deepEqual(await rows("SELECT xp FROM public.profiles ORDER BY xp"), [
      { xp: 100 },
      { xp: 300 },
    ]);
    await sql("SET ROLE authenticated");
    assert.equal((await rows("SELECT * FROM public.public_profiles")).length, 2);
    assert.equal((await rows("SELECT * FROM public.profiles")).length, 1);
    await assert.rejects(rows("SELECT weight_kg FROM public.public_profiles"), { code: "42703" });
    await assert.rejects(sql("UPDATE alo_cutover_private.profile_rank_projection SET xp=999"), {
      code: "42501",
    });
    assert.deepEqual(await rows(`SELECT * FROM public.check_achievements('${user}')`), []);
    assert.deepEqual(await rows(`SELECT * FROM public.check_achievements('${other}')`), []);
    assert.deepEqual(await rows("SELECT xp FROM public.public_profiles ORDER BY xp"), [
      { xp: 125 },
      { xp: 300 },
    ]);
    await sql("RESET ROLE");
    await sql(`SELECT set_config('fixture.race','off',false);
      INSERT INTO public.battles VALUES ('${user}','finished',false,'${user}','${other}'),
        ('${user}','finished',false,'${user}','${other}')`);
    await sql("SET ROLE authenticated");
    assert.deepEqual(await rows(`SELECT * FROM public.check_achievements('${user}')`), [
      { _achievement_id: "rival", _xp_reward: 50 },
    ]);
    assert.deepEqual(await rows(`SELECT * FROM public.check_achievements('${user}')`), []);
    assert.deepEqual(await rows("SELECT xp FROM public.public_profiles ORDER BY xp"), [
      { xp: 175 },
      { xp: 300 },
    ]);
    await sql(`SELECT set_config('fixture.uid','',false)`);
    assert.deepEqual(await rows(`SELECT * FROM public.check_achievements('${other}')`), []);
    assert.deepEqual(await rows("SELECT * FROM public.public_profiles"), []);
    await sql(
      `SELECT set_config('fixture.uid','${user}',false),set_config('fixture.claims','{"is_anonymous":true}',false)`,
    );
    assert.deepEqual(await rows("SELECT * FROM public.public_profiles"), []);
    await sql("RESET ROLE; SET ROLE anon");
    await assert.rejects(rows("SELECT * FROM public.public_profiles"), { code: "42501" });
    await sql("RESET ROLE");
    await sql(`DELETE FROM public.profiles WHERE id='${other}'`);
    assert.equal((await rows("SELECT * FROM public.public_profiles")).length, 1);
    await sql(once);
    assert.deepEqual(await rows("SELECT xp FROM public.profiles"), [{ xp: 175 }]);
    const options = await rows(
      "SELECT reloptions FROM pg_class WHERE oid='public.public_profiles'::regclass",
    );
    assert.ok(
      (options[0] as { reloptions: string[] }).reloptions.includes("security_invoker=true"),
    );
  } finally {
    await db.close();
  }
});
