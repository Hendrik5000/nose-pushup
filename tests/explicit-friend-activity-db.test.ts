import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("friend summary requires a separate workout choice, live friendship, and no block", async () => {
  const db = new PGlite();
  const ids = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-00000000000${i + 1}`);
  const [owner, friend, pending, stranger, guest] = ids;
  const workouts = Array.from(
    { length: 9 },
    (_, i) => `00000000-0000-4000-8000-00000000001${i + 1}`,
  );
  const [one, two, old, club, pendingW, strangerW, future, own, hidden] = workouts;
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.uid', true), '')::uuid$$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('is_anonymous', current_setting('app.guest', true) = 'true')$$;
      GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
      CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now(); RETURN NEW; END;$$;
      INSERT INTO auth.users VALUES ${ids.map((id) => `('${id}')`).join(",")};
      CREATE TABLE public.profiles(id uuid PRIMARY KEY, xp integer, share_activity boolean DEFAULT true);
      INSERT INTO public.profiles(id,xp) VALUES ${ids.map((id) => `('${id}',100)`).join(",")};
      CREATE TABLE public.workouts(id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users(id), count integer, created_at timestamptz);
      INSERT INTO public.workouts VALUES
        ('${one}','${friend}',12,now()), ('${two}','${friend}',20,now()),
        ('${old}','${friend}',30,now()-interval '10 days'), ('${club}','${friend}',40,now()),
        ('${pendingW}','${pending}',50,now()), ('${strangerW}','${stranger}',60,now()),
        ('${future}','${friend}',70,now()+interval '1 hour'), ('${own}','${owner}',80,now()),
        ('${hidden}','${friend}',999,now());
    `);
    const friendships = readFileSync(
      "supabase/migrations/20260704095648_b6a5ad90-bf4b-4fbe-9cd7-1b9c7d79724b.sql",
      "utf8",
    );
    await db.exec(friendships.split("-- Public profiles view")[0]);
    const hardening = readFileSync(
      "supabase/migrations/20261030100000_friend_codes_postfach.sql",
      "utf8",
    );
    const start = hardening.indexOf("CREATE OR REPLACE FUNCTION public.is_registered_user()");
    const end = hardening.indexOf("-- Random 8-character code", start);
    const guardStart = hardening.indexOf('DROP POLICY IF EXISTS "Users send friend requests"');
    const guardEnd = hardening.indexOf(
      "CREATE OR REPLACE FUNCTION public.friendships_guard",
      guardStart,
    );
    assert.ok(start >= 0 && end > start && guardStart >= 0 && guardEnd > guardStart);
    await db.exec(hardening.slice(start, end));
    await db.exec(hardening.slice(guardStart, guardEnd));
    await db.exec(`INSERT INTO public.friendships(requester_id,addressee_id,status) VALUES
      ('${owner}','${friend}','accepted'), ('${owner}','${pending}','pending'), ('${owner}','${guest}','accepted');`);
    const social = readFileSync("docs/security/alo-2027/draft.sql", "utf8");
    const fragment = (from: string, to: string) => {
      const first = social.indexOf(from);
      const last = social.indexOf(to, first);
      assert.ok(first >= 0 && last > first);
      return social.slice(first, last);
    };
    await db.exec(
      fragment("CREATE FUNCTION public.alo_member()", "CREATE FUNCTION public.alo_name"),
    );
    await db.exec(fragment("CREATE TABLE public.user_blocks", "-- Jede neue Freundschaft"));
    await db.exec(
      fragment("CREATE TABLE public.activity_shares", "CREATE FUNCTION public.activity_feed"),
    );
    await db.exec(`
      -- The actual social draft revokes internal functions from API roles.
      REVOKE ALL ON FUNCTION public.alo_member(), public.alo_blocked(uuid,uuid) FROM PUBLIC, anon, authenticated;
      ALTER TABLE public.activity_shares ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON public.activity_shares FROM PUBLIC, anon, authenticated;
      REVOKE ALL ON public.user_blocks FROM PUBLIC, anon, authenticated;
      REVOKE ALL ON FUNCTION public.share_activity(uuid,text) FROM PUBLIC, anon;
      GRANT EXECUTE ON FUNCTION public.share_activity(uuid,text) TO authenticated;
      INSERT INTO public.activity_shares(workout_id,user_id,audience) VALUES
        ('${one}','${friend}','friends'), ('${two}','${friend}','friends'),
        ('${old}','${friend}','friends'), ('${club}','${friend}','club'),
        ('${pendingW}','${pending}','friends'), ('${strangerW}','${stranger}','friends'),
        ('${future}','${friend}','friends'), ('${own}','${owner}','friends');
    `);
    await db.exec(readFileSync("docs/security/explicit-friend-activity/draft.sql", "utf8"));
    const login = async (id: string, guestUser = false, role = "authenticated") =>
      db.exec(`RESET ROLE; SET app.uid='${id}'; SET app.guest='${guestUser}'; SET ROLE ${role}`);
    const report = async (days = 7, target: string | null = null) =>
      (
        await db.query<{
          user_id: string;
          sessions: number | string;
        }>("SELECT * FROM public.friend_activity_summary($1,$2)", [days, target])
      ).rows.map((r) => [r.user_id, Number(r.sessions)]);
    const choose = (workout: string, include = true) =>
      db.query("SELECT public.set_activity_summary_share($1,$2)", [workout, include]);
    const choice = async (workout: string) =>
      (
        await db.query<{ choice: boolean | null }>(
          "SELECT public.get_activity_summary_choice($1) AS choice",
          [workout],
        )
      ).rows[0].choice;
    const readiness = () =>
      db.query<{ ready: number }>("SELECT public.friend_activity_summary_ready() AS ready");
    await login(owner);
    assert.equal((await readiness()).rows[0].ready, 1);
    await assert.rejects(db.query("SELECT public.alo_member()"));
    assert.equal(await choice(one), null);
    assert.equal(await choice(own), false);
    assert.deepEqual(await report(), []); // legacy profile true + feed share are not summary consent
    await assert.rejects(choose(one));
    await assert.rejects(
      db.query("UPDATE public.activity_shares SET include_in_friend_summary=true"),
    );
    await choose(own);
    assert.equal(await choice(own), true);
    await login(friend);
    assert.equal(await choice(own), null);
    await choose(one);
    await choose(two);
    await choose(old);
    await choose(future);
    await assert.rejects(choose(club));
    await assert.rejects(choose(hidden));
    await login(pending);
    await choose(pendingW);
    await login(stranger);
    await choose(strangerW);
    await login(owner);
    assert.deepEqual(await report(), [
      [owner, 1],
      [friend, 2],
    ]);
    assert.deepEqual(await report(1, friend), [[friend, 2]]);
    assert.deepEqual(await report(30, friend), [[friend, 3]]);
    assert.deepEqual(await report(7, pending), []);
    assert.deepEqual(await report(7, stranger), []);
    await assert.rejects(report(31));
    await login(friend);
    await choose(two, false);
    await db.query("SELECT public.share_activity($1,'club')", [one]);
    await db.query("SELECT public.share_activity($1,'friends')", [one]);
    assert.equal(await choice(one), false);
    await login(owner);
    assert.deepEqual(await report(7, friend), []);
    await login(friend);
    await choose(one);
    await login(owner);
    assert.deepEqual(await report(7, friend), [[friend, 1]]);
    await db.exec(
      `RESET ROLE; INSERT INTO public.user_blocks(blocker_id,blocked_id) VALUES ('${friend}','${owner}');`,
    );
    await login(owner);
    assert.deepEqual(await report(7, friend), []);
    await db.exec(
      `RESET ROLE; DELETE FROM public.user_blocks; INSERT INTO public.user_blocks(blocker_id,blocked_id) VALUES ('${owner}','${friend}');`,
    );
    await login(owner);
    assert.deepEqual(await report(7, friend), []);
    await db.exec(
      `RESET ROLE; DELETE FROM public.user_blocks; DELETE FROM public.friendships WHERE requester_id='${owner}' AND addressee_id='${friend}';`,
    );
    await login(owner);
    assert.deepEqual(await report(7, friend), []);
    await login(friend);
    await db.query("SELECT public.share_activity($1,'private')", [one]);
    assert.equal(await choice(one), null);
    await db.query("SELECT public.share_activity($1,'friends')", [one]);
    assert.equal(await choice(one), false);
    await login(guest, true);
    await assert.rejects(readiness());
    await assert.rejects(report());
    await assert.rejects(choose(own));
    await login("", false, "anon");
    await assert.rejects(readiness());
    await assert.rejects(report());
    await db.exec("RESET ROLE");
    assert.equal(
      (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.profiles WHERE xp=100"))
        .rows[0].n,
      ids.length,
    );
    assert.equal(
      (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.workouts")).rows[0].n,
      workouts.length,
    );
  } finally {
    await db.close();
  }
});
