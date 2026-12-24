import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const source = readFileSync(new URL("./original.sql", import.meta.url), "utf8");
const candidate = readFileSync(new URL("./achievement_once_candidate.sql", import.meta.url), "utf8");
const user = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const pg = new PGlite();
const sql = (q) => pg.exec(q);
const row = async (q) => (await pg.query(q)).rows[0];
try {
  await sql(`
    CREATE SCHEMA auth;
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('fixture.uid', true),'')::uuid
    $$;
    CREATE TABLE public.profiles (
      id uuid PRIMARY KEY, xp int NOT NULL DEFAULT 0, level int NOT NULL DEFAULT 1,
      current_streak int NOT NULL DEFAULT 0, battle_wins int NOT NULL DEFAULT 0,
      personal_bests jsonb DEFAULT '{}', updated_at timestamptz DEFAULT now()
    );
    CREATE FUNCTION public.calc_level(xp int) RETURNS int LANGUAGE sql IMMUTABLE AS $$ SELECT 1+xp/100 $$;
    CREATE TABLE public.achievements (
      id text PRIMARY KEY, condition_type text, condition_value int, xp_reward int, sort_order int
    );
    CREATE TABLE public.user_achievements (
      user_id uuid, achievement_id text, unlocked_at timestamptz, PRIMARY KEY(user_id,achievement_id)
    );
    CREATE TABLE public.daily_stats (user_id uuid,total_reps int);
    CREATE TABLE public.runs (user_id uuid);
    CREATE TABLE public.friendships (requester_id uuid,addressee_id uuid,status text);
    CREATE TABLE public.user_challenges (user_id uuid,completed_at timestamptz);
    INSERT INTO profiles(id,xp) VALUES ('${user}', 100),('${other}', 300);
    INSERT INTO achievements VALUES ('ten','total_reps',10,25,1),('twenty','total_reps',20,50,2);
    INSERT INTO daily_stats VALUES ('${user}',15),('${other}',100);
    -- Test-only timing fixture: a competing successful award appears after EXISTS
    -- but before the outer unique-key insert. No real parallel-session claim.
    CREATE FUNCTION fixture_competing_insert() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF pg_trigger_depth() = 1 AND current_setting('fixture.race',true) = 'on' THEN
        INSERT INTO user_achievements VALUES (NEW.user_id,NEW.achievement_id,NEW.unlocked_at);
        UPDATE profiles SET xp=xp+(SELECT xp_reward FROM achievements WHERE id=NEW.achievement_id)
          WHERE id=NEW.user_id;
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER fixture_competing_insert BEFORE INSERT ON user_achievements
      FOR EACH ROW EXECUTE FUNCTION fixture_competing_insert();
    SELECT set_config('fixture.uid','${user}',false), set_config('fixture.race','on',false);
  `);
  await sql(source);
  await sql("REVOKE ALL ON FUNCTION public.check_achievements(uuid) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.check_achievements(uuid) TO authenticated;");
  await sql("SET ROLE authenticated");
  assert.deepEqual((await pg.query(`SELECT * FROM public.check_achievements('${user}')`)).rows,[{_achievement_id:"ten",_xp_reward:25}]);
  await sql("RESET ROLE");
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${user}'`)).xp,150);
  assert.equal((await row("SELECT count(*)::int AS n FROM user_achievements")).n,1);
  console.log("Original: competing insert causes duplicate XP and a false new award.");
  // Restore fixture only. Candidate itself must not alter historical values.
  await sql(`DELETE FROM user_achievements; UPDATE profiles SET xp=100 WHERE id='${user}';`);
  await sql(candidate);
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${user}'`)).xp,100);
  await sql("SET ROLE authenticated");
  assert.deepEqual((await pg.query(`SELECT * FROM public.check_achievements('${user}')`)).rows,[]);
  assert.deepEqual((await pg.query(`SELECT * FROM public.check_achievements('${other}')`)).rows,[]);
  await sql("RESET ROLE");
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${user}'`)).xp,125);
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${other}'`)).xp,300);
  assert.equal((await row("SELECT count(*)::int AS n FROM user_achievements")).n,1);
  console.log("Candidate: conflict pays once and reports no new award; other account unchanged.");
  await sql(`SELECT set_config('fixture.race','off',false); INSERT INTO daily_stats VALUES ('${user}',10);`);
  await sql("SET ROLE authenticated");
  assert.deepEqual((await pg.query(`SELECT * FROM public.check_achievements('${user}')`)).rows,[{_achievement_id:"twenty",_xp_reward:50}]);
  assert.deepEqual((await pg.query(`SELECT * FROM public.check_achievements('${user}')`)).rows,[]);
  await sql("RESET ROLE");
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${user}'`)).xp,175);
  assert.equal((await row("SELECT count(*)::int AS n FROM user_achievements")).n,2);
  assert.equal((await row("SELECT has_function_privilege('anon','public.check_achievements(uuid)','EXECUTE') AS allowed")).allowed,false);
  assert.equal((await row("SELECT has_function_privilege('authenticated','public.check_achievements(uuid)','EXECUTE') AS allowed")).allowed,true);
  await sql(candidate);
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${user}'`)).xp,175);
  console.log("Legitimate award, repeat, existing balance and authorization retained.");
  await sql(source.replace("IF NOT FOUND THEN RETURN; END IF;","IF NOT FOUND THEN RETURN; END IF; -- alternate body").replace("DROP FUNCTION IF EXISTS public.check_achievements(uuid);",""));
  await assert.rejects(sql(candidate),/Unexpected check_achievements definition/);
  await sql("ROLLBACK");
  assert.equal((await row(`SELECT xp FROM profiles WHERE id='${user}'`)).xp,175);
  assert.ok((await row("SELECT prosrc FROM pg_proc WHERE oid='public.check_achievements(uuid)'::regprocedure")).prosrc.includes("alternate body"));
  console.log("Unexpected existing definition refuses migration without changing data or function.");
} finally { await pg.close(); }
