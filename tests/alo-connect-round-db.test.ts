import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("the sender and recipient join the same private chess round and confirm a result without granting XP", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002",
    c = "00000000-0000-4000-8000-000000000003",
    id = "00000000-0000-4000-8000-000000000021",
    other = "00000000-0000-4000-8000-000000000022";
  try {
    await db.exec(`
      create role anon;create role authenticated;create role service_role;
      create schema auth;grant usage on schema auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}'),('${c}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      create table public.friendships(requester_id uuid,addressee_id uuid,status text);insert into public.friendships values ('${a}','${b}','accepted');
      create table public.user_blocks(blocker_id uuid,blocked_id uuid);
      create function public.is_registered_user() returns boolean language sql stable set search_path to 'pg_catalog','public' as $$
        select auth.uid() is not null and coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false $$;
      create function public.are_friends(a uuid,b uuid) returns boolean language sql stable security definer set search_path to 'pg_catalog','public' as $$
        select a is not null and b is not null and a<>b and auth.uid() in (a,b) and exists(select 1 from public.friendships f where f.status='accepted' and
          ((f.requester_id=a and f.addressee_id=b) or (f.requester_id=b and f.addressee_id=a))) $$;
      create function public.alo_blocked(a uuid,b uuid) returns boolean language sql stable security definer set search_path to 'pg_catalog','public' as $$
        select exists(select 1 from public.user_blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a)) $$;
      create table public.workouts(id uuid primary key);
      create table public.messages(id uuid primary key);
    `);
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261231093000_alo_connect_friend_round.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const who = (user: string, guest = false) =>
      db.exec(
        `reset role;set role authenticated;select set_config('app.uid','${user}',false);select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const call = async <T>(fn: string, values: unknown[]) =>
      (
        await db.query<{ value: T }>(
          `select public.alo_connect_round_${fn}(${values.map((_, i) => "$" + (i + 1)).join(",")}) as value`,
          values,
        )
      ).rows[0].value;
    type Row = {
      id: string;
      peer: string;
      state: string;
      host: boolean;
      ownResult: string | null;
      otherReported: boolean;
      ownDone: boolean;
      challenge: string;
      loserOnly: boolean;
    };
    const list = (owner: string) => call<Row[]>("list", [owner]);
    const create = (owner: string, guest: string, round = id) =>
      call<boolean>("create", [
        owner,
        round,
        guest,
        "Schach Samstag 18 Uhr",
        "10 Liegestütze",
        true,
      ]);
    const act = (owner: string, action: string, result: string | null = null, round = id) =>
      call<boolean>("act", [owner, round, action, result]);
    await who(a);
    await assert.rejects(create(a, c));
    assert.equal(await create(a, b), true);
    assert.equal(await create(a, b), true);
    assert.equal((await list(a))[0].id, id);
    assert.equal(await act(a, "accept"), false);
    assert.equal(await act(a, "report", "host"), false);
    await assert.rejects(db.query("select * from alo_connect_round_private.rounds"));
    await who(c);
    assert.deepEqual(await list(c), []);
    assert.equal(await act(c, "accept"), false);
    await assert.rejects(list(a));
    await who(b, true);
    await assert.rejects(act(b, "accept"));
    await who(b);
    const pending = (await list(b))[0];
    assert.equal(pending.id, id);
    assert.equal(pending.peer, a);
    assert.equal(pending.state, "pending");
    assert.equal(await act(b, "accept"), true);
    assert.equal(await act(b, "accept"), true);
    assert.equal((await list(b))[0].state, "accepted");
    await who(a);
    assert.equal((await list(a))[0].state, "accepted");
    assert.equal(await act(a, "report", "host"), true);
    await who(b);
    assert.equal((await list(b))[0].ownResult, null);
    assert.equal((await list(b))[0].otherReported, true);
    assert.equal(await act(b, "report", "guest"), true);
    assert.equal((await list(b))[0].state, "accepted");
    assert.equal(await act(b, "challenge_done"), false);
    assert.equal(await act(b, "report", "host"), true);
    assert.equal((await list(b))[0].state, "completed");
    assert.equal(await act(b, "challenge_done"), true);
    assert.equal((await list(b))[0].ownDone, true);
    await who(a);
    assert.equal((await list(a))[0].state, "completed");
    assert.equal((await list(a))[0].ownResult, "host");
    assert.equal(await act(a, "challenge_done"), false);
    assert.equal(await act(a, "report", "guest"), false);
    assert.equal(await act(a, "cancel"), false);
    assert.equal(await create(a, b, other), true);
    await db.exec(`reset role;insert into public.user_blocks values ('${b}','${a}')`);
    await who(b);
    assert.deepEqual(await list(b), []);
    assert.equal(await act(b, "accept", null, other), false);
    await db.exec("reset role");
    assert.equal(
      (await db.query<{ count: number }>("select count(*)::int as count from public.workouts"))
        .rows[0].count,
      0,
    );
    assert.equal(
      (await db.query<{ count: number }>("select count(*)::int as count from public.messages"))
        .rows[0].count,
      0,
    );
    await db.exec("set role anon");
    await assert.rejects(list(a));
    await db.exec("reset role;set role service_role");
    await assert.rejects(list(a));
    await db.exec(`reset role;delete from auth.users where id='${b}'`);
    assert.equal(
      (
        await db.query<{ count: number }>(
          "select count(*)::int as count from alo_connect_round_private.rounds",
        )
      ).rows[0].count,
      0,
    );
  } finally {
    await db.close();
  }
});
