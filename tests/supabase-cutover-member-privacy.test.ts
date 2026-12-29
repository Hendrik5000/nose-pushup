import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const sql = readFileSync(
  new URL("../docs/security/supabase-cutover/member-privacy.sql", import.meta.url),
  "utf8",
);
const owner = "10000000-0000-4000-8000-000000000001";
const friend = "10000000-0000-4000-8000-000000000002";
const stranger = "10000000-0000-4000-8000-000000000003";
const club = "20000000-0000-4000-8000-000000000001";
const oldGroup = "30000000-0000-4000-8000-000000000001";

test("social RLS helpers cannot probe other memberships and legacy group creation always has an owner", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      CREATE FUNCTION public.is_registered_user() RETURNS boolean LANGUAGE sql STABLE AS $$
        SELECT auth.uid() IS NOT NULL AND COALESCE(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous','false')='false' $$;
      CREATE TABLE public.club_members(club_id uuid,user_id uuid,PRIMARY KEY(club_id,user_id));
      CREATE TABLE public.conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text,name text,created_by uuid);
      CREATE TABLE public.conversation_members(conversation_id uuid REFERENCES public.conversations(id),user_id uuid,role text default 'member',PRIMARY KEY(conversation_id,user_id));
      CREATE TABLE public.friendships(a uuid,b uuid);
      CREATE FUNCTION public.are_friends(a uuid,b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT EXISTS(SELECT 1 FROM public.friendships f WHERE (f.a=$1 AND f.b=$2) OR (f.a=$2 AND f.b=$1)) $$;
      CREATE TABLE public.user_achievements(id integer,n integer);
      CREATE FUNCTION public.protect_user_achievements() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
        BEGIN NEW.n:=OLD.n; RETURN NEW; END $$;
      CREATE TRIGGER protect BEFORE UPDATE ON public.user_achievements FOR EACH ROW EXECUTE FUNCTION public.protect_user_achievements();
      GRANT EXECUTE ON FUNCTION public.protect_user_achievements() TO authenticated;
      INSERT INTO public.club_members VALUES ('${club}','${owner}'), ('${club}','${friend}');
      INSERT INTO public.conversations VALUES ('${oldGroup}','group','Other group','${friend}');
      INSERT INTO public.conversation_members VALUES ('${oldGroup}','${friend}','owner');
      INSERT INTO public.friendships VALUES ('${owner}','${friend}');
    `);
    await db.exec(sql);
    await db.exec(`
      ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;
      CREATE POLICY club_self ON public.club_members FOR SELECT TO authenticated
        USING (user_id=auth.uid() OR public.is_club_member(club_id,auth.uid()));
      GRANT SELECT ON public.club_members TO authenticated;
      SET ROLE authenticated;
    `);
    const call = async (functionName: string, id: string, who: string | null) => {
      const result = await db.query<{ member: boolean }>(
        `SELECT public.${functionName}($1,$2) AS member`,
        [id, who],
      );
      return result.rows[0].member;
    };
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [owner]);
    assert.equal(await call("is_club_member", club, owner), true);
    assert.equal(await call("is_club_member", club, friend), false);
    assert.equal(await call("is_club_member", club, null), false);
    assert.equal(await call("is_conversation_member", oldGroup, friend), false);
    assert.equal(await call("is_conversation_member", oldGroup, owner), false);
    assert.equal((await db.query("SELECT * FROM public.club_members")).rows.length, 2);
    await assert.rejects(db.query("SELECT public.create_group('x', ARRAY[$1::uuid])", [stranger]));
    const group = await db.query<{ id: string }>(
      "SELECT public.create_group('x', ARRAY[$1::uuid]) AS id",
      [friend],
    );
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [stranger]);
    assert.equal((await db.query("SELECT * FROM public.club_members")).rows.length, 0);
    assert.equal(await call("is_club_member", club, friend), false);
    const grant = await db.query<{ executable: boolean }>(
      "SELECT has_function_privilege('authenticated','public.protect_user_achievements()','EXECUTE') AS executable",
    );
    assert.equal(grant.rows[0].executable, false);
    await db.exec("RESET ROLE");
    const roles = await db.query(
      "SELECT user_id,role FROM public.conversation_members WHERE conversation_id=$1 ORDER BY user_id",
      [group.rows[0].id],
    );
    assert.deepEqual(roles.rows, [
      { user_id: owner, role: "owner" },
      { user_id: friend, role: "member" },
    ]);
    await db.exec(
      "INSERT INTO public.user_achievements VALUES(1,5); UPDATE public.user_achievements SET n=9;",
    );
    assert.equal(
      (await db.query<{ n: number }>("SELECT n FROM public.user_achievements")).rows[0].n,
      5,
    );
  } finally {
    await db.close();
  }
});
