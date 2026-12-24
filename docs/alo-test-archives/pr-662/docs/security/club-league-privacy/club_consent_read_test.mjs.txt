import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const run = (sql) => db.exec(sql);
const query = async (sql) => (await db.query(sql)).rows;
const users = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000000${i + 1}`);
const [a, b, c, d, e, f] = users;
const club = "10000000-0000-4000-8000-000000000001",
  other = "10000000-0000-4000-8000-000000000002";
const setUser = async (uid) => {
  await run("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await run("SET ROLE authenticated");
};
try {
  await run(`
 CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now();RETURN NEW;END;$$;
 GRANT USAGE ON SCHEMA public,auth TO authenticated,anon,service_role;
 CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,avatar_url text,level integer DEFAULT 1);
 CREATE TABLE public.daily_stats(user_id uuid,day date,total_reps integer);
 INSERT INTO auth.users VALUES ${users.map((u) => `('${u}')`).join(",")};
 INSERT INTO public.profiles(id,display_name) VALUES ${users.map((u, i) => `('${u}','Test ${i + 1}')`).join(",")};
 INSERT INTO public.daily_stats VALUES ${users.map((u, i) => `('${u}',CURRENT_DATE,${(i + 1) * 10})`).join(",")};
 `);
  const source =
    process.env.ALO_CLUB_SOURCE_FILE ??
    new URL(
      "../../../supabase/migrations/20260901075350_8cb22a60-375b-48a3-8bee-de1c4d089c66.sql",
      import.meta.url,
    );
  // Use the actual club tables/functions/policies from the source migration only;
  // unrelated battle schema in its second half is not part of this fixture.
  const clubSql = readFileSync(source, "utf8").split("-- ========== BATTLES 2.0 ==========")[0];
  await run(clubSql);
  // Later owner-only membership creation restriction.
  const restriction =
    process.env.ALO_CLUB_RESTRICTION_FILE ??
    new URL(
      "../../../supabase/migrations/20260910075418_c6cd17f0-abd7-4793-867a-ead6cf1011e0.sql",
      import.meta.url,
    );
  await run(readFileSync(restriction, "utf8"));
  await run(
    `INSERT INTO public.clubs(id,name,code,owner_id) VALUES('${club}','Privat','TESTA','${a}'),('${other}','Anderer Club','TESTB','${d}');INSERT INTO public.club_members(club_id,user_id,role) VALUES('${club}','${a}','owner'),('${club}','${b}','member'),('${club}','${c}','member'),('${club}','${e}','member'),('${other}','${d}','owner');`,
  );
  await setUser(f);
  assert.equal(
    (await query("SELECT * FROM public.club_league()")).length,
    2,
    "old leak reproduced with fixture",
  );
  await run("RESET ROLE");
  await run(readFileSync(new URL("./club_privacy_candidate.sql", import.meta.url), "utf8"));
  await run(readFileSync(new URL("./club_consent_read_candidate.sql", import.meta.url), "utf8"));
  await setUser(f);
  assert.deepEqual(await query("SELECT * FROM public.club_league()"), []);
  assert.deepEqual(await query(`SELECT * FROM public.club_league_consent('${club}')`), []);
  assert.deepEqual(await query(`SELECT public.is_club_member('${club}','${a}') result`), [
    { result: false },
  ]);
  assert.deepEqual(await query(`SELECT * FROM public.club_week_stats('${club}')`), []);
  await setUser(a);
  assert.deepEqual(await query(`SELECT public.is_club_member('${club}','${a}') result`), [
    { result: true },
  ]);
  assert.equal((await query(`SELECT * FROM public.club_week_stats('${club}')`)).length, 4);
  await run(
    `UPDATE public.clubs SET league_public=true WHERE id='${club}';UPDATE public.club_members SET league_activity_public=true WHERE club_id='${club}' AND user_id='${a}';`,
  );
  assert.deepEqual(await query("SELECT * FROM public.club_league()"), []);
  await setUser(b);
  assert.deepEqual(await query(`SELECT * FROM public.club_league_consent('${club}')`), [
    { club_public: true, activity_public: false, owner: false },
  ]);
  await assert.rejects(
    () => query("SELECT league_activity_public FROM public.club_members"),
    /permission denied/,
  );
  assert.equal(
    (await query(`SELECT role FROM public.club_members WHERE club_id='${club}'`)).length,
    4,
  );
  await run(
    `UPDATE public.club_members SET league_activity_public=true WHERE club_id='${club}' AND user_id='${b}';`,
  );
  await assert.rejects(
    () => run(`UPDATE public.club_members SET role='owner' WHERE user_id='${b}'`),
    /permission denied/,
  );
  await run(`UPDATE public.club_members SET league_activity_public=true WHERE user_id='${e}'`); // RLS must silently affect zero rows.
  assert.deepEqual(await query(`SELECT * FROM public.club_league_consent('${club}')`), [
    { club_public: true, activity_public: true, owner: false },
  ]);
  await setUser(c);
  await run(
    `UPDATE public.club_members SET league_activity_public=true WHERE club_id='${club}' AND user_id='${c}';`,
  );
  await setUser(f);
  const league = await query("SELECT name,members,week_reps FROM public.club_league()");
  assert.deepEqual(league, [{ name: "Privat", members: 3, week_reps: 60 }]); // e and all other club excluded.
  await setUser(b);
  await run(`UPDATE public.club_members SET league_activity_public=false WHERE user_id='${b}'`);
  await setUser(f);
  assert.deepEqual(await query("SELECT * FROM public.club_league()"), []);
  await run("RESET ROLE");
  await run("SET ROLE anon");
  await assert.rejects(() => query("SELECT * FROM public.club_league()"), /permission denied/);
  await assert.rejects(
    () => query(`SELECT * FROM public.club_league_consent('${club}')`),
    /permission denied/,
  );
  console.log(
    "PASS: reproduced old leak; private defaults, exact member checks, private internal stats retained, owner plus 3 consenting members, opted-out totals excluded, revocation and anon denial.",
  );
} finally {
  await db.close();
}
