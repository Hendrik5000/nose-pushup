import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("timed Secret Drop is returned only to the original current DM pair after server time", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  const c = "00000000-0000-4000-8000-000000000003";
  const dm = "00000000-0000-4000-8000-000000000011";
  const group = "00000000-0000-4000-8000-000000000012";
  const id = "00000000-0000-4000-8000-000000000021";
  const stamp = new Date(Date.now() + 3600_000).toISOString();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; grant usage on schema auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}'), ('${c}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      create table public.conversations(id uuid primary key, kind text not null);
      create table public.conversation_members(conversation_id uuid references public.conversations(id) on delete cascade,user_id uuid references auth.users(id) on delete cascade,primary key(conversation_id,user_id));
      create table public.user_blocks(blocker_id uuid,blocked_id uuid);
      insert into public.conversations values ('${dm}','dm'),('${group}','group');
      insert into public.conversation_members values ('${dm}','${a}'),('${dm}','${b}'),('${group}','${a}'),('${group}','${b}');
      create function public.is_registered_user() returns boolean language sql stable set search_path to 'pg_catalog','public' as $$
        select auth.uid() is not null and coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false $$;
      create table public.friendships(requester_id uuid,addressee_id uuid,status text);
      insert into public.friendships values ('${a}','${b}','accepted'),('${a}','${c}','accepted');
      create function public.are_friends(a uuid,b uuid) returns boolean language sql stable security definer set search_path to 'pg_catalog','public' as $$
        select a is not null and b is not null and a<>b and auth.uid() in (a,b)
          and exists(select 1 from public.friendships f where f.status='accepted' and
            ((f.requester_id=a and f.addressee_id=b) or (f.requester_id=b and f.addressee_id=a))) $$;
      create function public.alo_blocked(a uuid,b uuid) returns boolean language sql stable security definer set search_path to 'pg_catalog','public' as $$
        select exists(select 1 from public.user_blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a)) $$;
      create function public.can_post_in_conversation(p_conv uuid) returns boolean language sql stable security definer set search_path to 'pg_catalog','public' as $$
        select coalesce((select case when not exists(select 1 from public.conversation_members m where m.conversation_id=p_conv and m.user_id=auth.uid()) then false
          when c.kind='dm' then exists(select 1 from public.conversation_members o where o.conversation_id=p_conv and o.user_id<>auth.uid() and public.are_friends(auth.uid(),o.user_id))
          else true end from public.conversations c where c.id=p_conv),false) $$;
    `);
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261231073800_nexus_timed_secret_drops.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const owner = (who: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${who}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const put = async (who: string, room: string, body: string = "Private test note", at = stamp) =>
      (
        await db.query<{ saved: boolean }>(
          "select public.alo_nexus_secret_drop_create($1,$2,$3,$4,$5) as saved",
          [who, room, id, at, body],
        )
      ).rows[0].saved;
    const list = async (who: string, room = dm) =>
      (
        await db.query<{ rows: { id: string; body: string | null; released: boolean }[] }>(
          "select public.alo_nexus_secret_drop_list($1,$2) as rows",
          [who, room],
        )
      ).rows[0].rows;
    const remove = async (who: string) =>
      (
        await db.query<{ removed: boolean }>(
          "select public.alo_nexus_secret_drop_remove($1,$2,$3) as removed",
          [who, dm, id],
        )
      ).rows[0].removed;
    await owner(a);
    await assert.rejects(put(a, group));
    await assert.rejects(put(a, dm, "bad", new Date(Date.now() - 1000).toISOString()));
    assert.equal(await put(a, dm), true);
    assert.equal(await put(a, dm), true);
    assert.equal(await put(a, dm, "Different"), false);
    assert.equal((await list(a))[0].body, null);
    assert.equal((await list(a))[0].released, false);
    await assert.rejects(db.query("select body from alo_nexus_drop_private.drops"));
    await owner(b);
    assert.equal((await list(b))[0].body, null);
    assert.equal(await remove(b), false);
    await owner(c);
    await assert.rejects(list(c));
    await assert.rejects(put(a, dm));
    await db.exec(
      `reset role; delete from public.conversation_members where conversation_id='${dm}' and user_id='${b}'; insert into public.conversation_members values ('${dm}','${c}')`,
    );
    await owner(c);
    assert.deepEqual(await list(c), []);
    await owner(a);
    assert.deepEqual(await list(a), []);
    await db.exec(
      `reset role; delete from public.conversation_members where conversation_id='${dm}' and user_id='${c}'; insert into public.conversation_members values ('${dm}','${b}'); insert into public.user_blocks values ('${b}','${a}')`,
    );
    await owner(b);
    await assert.rejects(list(b));
    await db.exec(
      "reset role; delete from public.user_blocks; update alo_nexus_drop_private.drops set created_at=now()-interval '2 hours',opens_at=now()-interval '1 hour'",
    );
    await owner(b);
    assert.equal((await list(b))[0].released, true);
    assert.equal((await list(b))[0].body, "Private test note");
    await db.exec(
      `reset role; update public.friendships set status='pending' where requester_id='${a}' and addressee_id='${b}'`,
    );
    await owner(b);
    await assert.rejects(list(b));
    await db.exec(
      `reset role; update public.friendships set status='accepted' where requester_id='${a}' and addressee_id='${b}'`,
    );
    await owner(a, true);
    await assert.rejects(list(a));
    await db.exec("reset role; set role anon");
    await assert.rejects(list(a));
    await db.exec("reset role; set role service_role");
    await assert.rejects(list(a));
    await owner(a);
    assert.equal(await remove(a), true);
    assert.equal(await remove(a), true);
    assert.equal(await put(a, dm), false);
    assert.deepEqual(await list(a), []);
    await db.exec("reset role");
    assert.deepEqual((await db.query("select body from alo_nexus_drop_private.drops")).rows, [
      { body: null },
    ]);
    await db.query("delete from auth.users where id=$1", [a]);
    assert.deepEqual((await db.query("select id from alo_nexus_drop_private.drops")).rows, []);
  } finally {
    await db.close();
  }
});
