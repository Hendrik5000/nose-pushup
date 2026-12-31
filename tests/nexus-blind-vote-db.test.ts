import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("group blind ballots remain private; immutable ballots yield only one thresholded tally", async () => {
  const db = new PGlite();
  const ids = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000000${i + 1}`);
  const [a, b, c, d, e, f] = ids;
  const group = "00000000-0000-4000-8000-000000000011",
    dm = "00000000-0000-4000-8000-000000000012";
  const poll = "00000000-0000-4000-8000-000000000021",
    small = "00000000-0000-4000-8000-000000000022";
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; grant usage on schema auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);
      insert into auth.users values ${ids.map((id) => `('${id}')`).join(",")};
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      create table public.conversations(id uuid primary key, kind text not null);
      create table public.conversation_members(conversation_id uuid references public.conversations(id) on delete cascade,user_id uuid references auth.users(id) on delete cascade,primary key(conversation_id,user_id));
      insert into public.conversations values ('${dm}','dm'),('${group}','group');
      insert into public.conversation_members values ('${dm}','${a}'),('${dm}','${b}'),
        ('${group}','${a}'),('${group}','${b}'),('${group}','${c}'),('${group}','${d}');
      create function public.is_registered_user() returns boolean language sql stable set search_path to 'pg_catalog','public' as $$
        select auth.uid() is not null and coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false $$;
      create function public.can_post_in_conversation(p_conv uuid) returns boolean language sql stable security definer set search_path to 'pg_catalog','public' as $$
        select exists(select 1 from public.conversation_members m where m.conversation_id=p_conv and m.user_id=auth.uid()) $$;
    `);
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/20261231083000_nexus_blind_vote.sql", import.meta.url),
        "utf8",
      ),
    );
    const who = (id: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const call = async <T>(fn: string, values: unknown[]) =>
      (
        await db.query<{ value: T }>(
          `select public.alo_nexus_blind_vote_${fn}(${values.map((_, i) => "$" + (i + 1)).join(",")}) as value`,
          values,
        )
      ).rows[0].value;
    type Row = {
      id: string;
      question: string;
      mine: boolean;
      closed: boolean;
      expired: boolean;
      voted: boolean;
      yes: number | null;
      no: number | null;
    };
    const list = (owner: string, room = group) => call<Row[]>("list", [owner, room]);
    const create = (owner: string, id = poll, room = group, question = "Schach?") =>
      call<boolean>("create", [owner, room, id, question]);
    const cast = (owner: string, choice: boolean, id = poll) =>
      call<boolean>("cast", [owner, group, id, choice]);
    const close = (owner: string, id = poll) => call<boolean>("close", [owner, group, id]);
    await who(a);
    await assert.rejects(create(a, poll, dm));
    assert.equal(await create(a), true);
    assert.equal(await create(a), true);
    assert.equal(await create(a, poll, group, "Andere Frage"), false);
    assert.equal(await cast(a, true), true);
    assert.equal(await cast(a, true), true);
    assert.equal(await cast(a, false), false);
    assert.deepEqual(await list(a), [
      {
        id: poll,
        question: "Schach?",
        mine: true,
        closed: false,
        expired: false,
        voted: true,
        yes: null,
        no: null,
      },
    ]);
    for (const table of ["polls", "eligible", "ballots"])
      await assert.rejects(db.query(`select * from alo_nexus_vote_private.${table}`));
    await who(b);
    assert.equal((await list(b))[0].voted, false);
    assert.equal(await cast(b, false), true);
    assert.equal(await close(b), false);
    await assert.rejects(list(a));
    await who(c, true);
    await assert.rejects(cast(c, true));
    await who(c);
    assert.equal(await cast(c, true), true);
    await who(d);
    assert.equal(await cast(d, false), true);
    await who(f);
    await assert.rejects(list(f));
    await db.exec(`reset role; delete from public.conversation_members where conversation_id='${group}' and user_id='${d}';
      insert into public.conversation_members values ('${group}','${e}')`);
    await who(d);
    await assert.rejects(list(d));
    await who(e);
    assert.deepEqual(await list(e), []);
    assert.equal(await cast(e, true), false);
    await who(a);
    assert.equal(await close(a), true);
    assert.equal(await close(a), true);
    assert.deepEqual(await list(a), [
      {
        id: poll,
        question: "Schach?",
        mine: true,
        closed: true,
        expired: false,
        voted: false,
        yes: 2,
        no: 1,
      },
    ]);
    await who(b);
    assert.equal(await cast(b, true), false);
    assert.equal((await list(b))[0].yes, 2);
    await db.exec("reset role");
    assert.equal(
      (
        await db.query<{ count: number }>(
          "select count(*)::int as count from alo_nexus_vote_private.ballots",
        )
      ).rows[0].count,
      0,
    );
    await who(a);
    assert.equal(await create(a, small), true);
    assert.equal(await cast(a, true, small), true);
    assert.equal(await close(a, small), true);
    const suppressed = (await list(a)).find((p) => p.id === small)!;
    assert.equal(suppressed.closed, true);
    assert.equal(suppressed.yes, null);
    assert.equal(suppressed.no, null);
    await db.exec("reset role; set role anon");
    await assert.rejects(list(a));
    await db.exec("reset role; set role service_role");
    await assert.rejects(list(a));
    await db.exec(`reset role; delete from auth.users where id='${b}'`);
    await who(a);
    assert.equal((await list(a)).find((p) => p.id === poll)?.no, 1);
    await db.exec(`reset role; delete from public.conversations where id='${group}'`);
    assert.equal(
      (
        await db.query<{ count: number }>(
          "select count(*)::int as count from alo_nexus_vote_private.polls",
        )
      ).rows[0].count,
      0,
    );
  } finally {
    await db.close();
  }
});
