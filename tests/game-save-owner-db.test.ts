import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

test("game save RPCs keep slots and revisions isolated across account switches without direct grants", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    await db.exec(`
      create role anon;create role authenticated;create role service_role;
      create schema auth;create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'),('${b}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      grant usage on schema auth to authenticated,anon,service_role;
      grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;
      create function public.is_registered_user() returns boolean language sql stable as $$ select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true' $$;
    `);
    const draft = await fs.readFile(
      new URL("../docs/security/alo-2027/draft.sql", import.meta.url),
      "utf8",
    );
    const member = draft.match(/CREATE FUNCTION public\.alo_member\(\)[\s\S]*?END \$\$;/)?.[0];
    const game = draft.match(/CREATE TABLE public\.game_saves[\s\S]*?(?=-- ALO-195 Geräte)/)?.[0];
    assert.ok(member && game);
    await db.exec(
      member +
        "\n" +
        game +
        `
      alter table public.game_saves enable row level security;
      revoke all on public.game_saves from public,anon,authenticated;
      revoke all on function public.game_save_read(text,integer),public.game_save_write(text,integer,jsonb,integer) from public,anon,authenticated;
      grant execute on function public.game_save_read(text,integer),public.game_save_write(text,integer,jsonb,integer) to authenticated,service_role;
    `,
    );
    const owner = (id: string, guest = false) =>
      db.exec(
        `reset role;set role authenticated;select set_config('app.uid','${id}',false);select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    await owner(a);
    await db.query("select public.game_save_write('neonhain',0,'{\"old\":true}'::jsonb,0)");
    await db.exec("reset role");
    const before = (await db.query("select * from public.game_saves")).rows;
    await db.exec(
      await fs.readFile(
        new URL(
          "../supabase/migrations/20261231031300_game_save_expected_owner.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.deepEqual((await db.query("select * from public.game_saves")).rows, before);
    const read = (id: string, slot = 0) =>
      db.query("select revision,data from public.game_save_read_for_owner($1,'neonhain',$2)", [
        id,
        slot,
      ]);
    const write = async (id: string, value: unknown, revision: number, slot = 0) =>
      (
        await db.query<{ revision: number | null }>(
          "select public.game_save_write_for_owner($1,'neonhain',$2,$3::jsonb,$4) as revision",
          [id, slot, JSON.stringify(value), revision],
        )
      ).rows[0].revision;
    await owner(a);
    assert.deepEqual((await read(a)).rows, [{ revision: 1, data: { old: true } }]);
    assert.equal(await write(a, { new: true }, 1), 2);
    assert.equal(await write(a, { stale: true }, 1), null);
    assert.equal(await write(a, { slot: 1 }, 0, 1), 1);
    assert.equal(await write(a, { slot: 1 }, 0, 1), null);
    await assert.rejects(read(b));
    await assert.rejects(write(b, { no: true }, 0));
    await assert.rejects(write(a, { no: true }, 0, 3));
    await assert.rejects(write(a, { tooBig: "x".repeat(33000) }, 0, 2));
    await assert.rejects(db.exec("select * from public.game_saves"));
    await owner(b);
    await assert.rejects(read(a));
    await assert.rejects(write(a, { wrongSession: true }, 2));
    assert.deepEqual((await read(b)).rows, []);
    assert.equal(await write(b, { b: true }, 0), 1);
    await owner(a, true);
    await assert.rejects(read(a));
    await assert.rejects(write(a, { guest: true }, 2));
    assert.deepEqual(
      (await db.query("select * from public.game_save_read('neonhain',0)")).rows,
      [],
    );
    await db.exec("reset role;set role anon");
    await assert.rejects(read(a));
    await assert.rejects(write(a, { anon: true }, 2));
    await owner(a);
    assert.deepEqual((await read(a)).rows, [{ revision: 2, data: { new: true } }]);
    assert.equal(
      (
        await db.query<{ revision: number }>(
          "select public.game_save_write('neonhain',0,'{\"compat\":true}'::jsonb,2) as revision",
        )
      ).rows[0].revision,
      3,
    );
    await db.exec(
      "reset role;set role service_role;select set_config('app.uid','',false);select set_config('app.jwt','{}',false);",
    );
    assert.deepEqual(
      (await db.query("select * from public.game_save_read('neonhain',0)")).rows,
      [],
    );
    await db.exec("reset role");
    const fns = (
      await db.query(
        `select n.nspname,p.proname,p.prosecdef,has_function_privilege('anon',p.oid,'execute') as anon_exec,has_function_privilege('authenticated',p.oid,'execute') as auth_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='alo_game_save_private' or (n.nspname='public' and p.proname like 'game_save_%') order by n.nspname,p.proname`,
      )
    ).rows as {
      nspname: string;
      proname: string;
      prosecdef: boolean;
      anon_exec: boolean;
      auth_exec: boolean;
    }[];
    assert.equal(fns.length, 6);
    assert.ok(
      fns.every(
        (fn) =>
          fn.auth_exec &&
          !fn.anon_exec &&
          fn.prosecdef === (fn.nspname === "alo_game_save_private"),
      ),
    );
  } finally {
    await db.close();
  }
});

test("owner guard fails before creating RPCs if historical save schema is missing", async () => {
  const db = new PGlite();
  try {
    const migration = await fs.readFile(
      new URL(
        "../supabase/migrations/20261231031300_game_save_expected_owner.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await assert.rejects(db.exec(migration), /ALO 2027 game save schema must be installed/);
    assert.deepEqual(
      (await db.query("select to_regnamespace('alo_game_save_private') as schema")).rows,
      [{ schema: null }],
    );
  } finally {
    await db.close();
  }
});
