import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
test("workspace guarded RPCs enforce the expected JWT owner, regular accounts, revisions and own-only erase", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    await db.exec(`
 create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values ('${a}'), ('${b}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
 grant usage on schema auth to authenticated,anon;grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
 create table public.rooms(id uuid primary key);
 create table public.messages(id uuid primary key, room_id uuid,conversation_id uuid,content text,created_at timestamptz default now());
 create function public.is_conversation_member(uuid,uuid) returns boolean language sql stable as $$ select false $$;
 `);
    const migrate = async (name: string) =>
      db.exec(
        await fs.readFile(
          new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
          "utf8",
        ),
      );
    await migrate("20261019210000_alo_workspace");
    const owner = async (id: string, guest = false) =>
      db.exec(
        `reset role;set role authenticated;select set_config('app.uid','${id}',false);select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    await owner(a);
    await db.query(
      "select public.alo_sync_record('existing','task','{\"title\":\"old\"}'::jsonb,false,0)",
    );
    await db.exec("reset role");
    const before = (
      await db.query(
        "select user_id,id,kind,body,revision,deleted from public.alo_records order by id",
      )
    ).rows;
    await migrate("20261231010500_workspace_expected_owner");
    assert.deepEqual(
      (
        await db.query(
          "select user_id,id,kind,body,revision,deleted from public.alo_records order by id",
        )
      ).rows,
      before,
    );
    const push = async (
      expected: string,
      id: string,
      value: unknown,
      revision: number,
      deleted = false,
    ) =>
      (
        await db.query<{ revision: number | string }>(
          "select revision from public.alo_sync_record_for_owner($1,$2,'task',$3::jsonb,$4,$5)",
          [expected, id, JSON.stringify(value), deleted, revision],
        )
      ).rows.map((r) => Number(r.revision));
    const wipe = async (expected: string) =>
      db.query("select public.alo_erase_workspace_for_owner($1)", [expected]);
    await owner(a);
    const legacy = await db.query<{ revision: number | string }>(
      "select revision from public.alo_sync_record('existing','task','{\"title\":\"compatibility\"}'::jsonb,false,1)",
    );
    assert.equal(Number(legacy.rows[0]?.revision), 2);
    assert.deepEqual(await push(a, "shared-id", { title: "A" }, 0), [1]);
    assert.deepEqual(await push(a, "shared-id", { title: "new A" }, 1), [2]);
    assert.deepEqual(await push(a, "shared-id", { title: "stale" }, 1), []);
    await assert.rejects(push(b, "forged", { title: "no" }, 0));
    await assert.rejects(wipe(b));
    await assert.rejects(
      db.exec(
        "insert into public.alo_records(user_id,id,kind) values ('" + a + "','direct','task')",
      ),
    );
    await owner(b);
    await assert.rejects(push(a, "shared-id", { title: "wrong session" }, 2));
    await assert.rejects(wipe(a));
    assert.deepEqual((await db.query("select id from public.alo_records")).rows, []);
    assert.deepEqual(await push(b, "shared-id", { title: "B" }, 0), [1]);
    await owner(a, true);
    await assert.rejects(push(a, "guest", { title: "no" }, 0));
    await assert.rejects(wipe(a));
    await db.exec("reset role;set role anon");
    await assert.rejects(push(a, "anon", { title: "no" }, 0));
    await assert.rejects(wipe(a));
    await owner(a);
    await wipe(a);
    assert.deepEqual(
      (await db.query("select id,body,deleted from public.alo_records order by id")).rows,
      [
        { id: "existing", body: {}, deleted: true },
        { id: "shared-id", body: {}, deleted: true },
      ],
    );
    await owner(b);
    assert.deepEqual((await db.query("select id,body,deleted from public.alo_records")).rows, [
      { id: "shared-id", body: { title: "B" }, deleted: false },
    ]);
    await db.exec("reset role");
    const security = (
      await db.query(
        "select n.nspname,p.proname,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE') as anon_exec,has_function_privilege('authenticated',p.oid,'EXECUTE') as auth_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname in ('alo_sync_record','alo_erase_workspace','alo_sync_record_for_owner','alo_erase_workspace_for_owner')) or n.nspname='alo_workspace_private'",
      )
    ).rows;
    assert.equal(security.length, 6);
    for (const row of security) {
      assert.equal(row.prosecdef, row.nspname === "alo_workspace_private");
      assert.equal(row.anon_exec, false);
      assert.equal(row.auth_exec, true);
      assert.deepEqual(row.proconfig, ['search_path=""']);
    }
    const schema = (
      await db.query(
        "select has_schema_privilege('anon','alo_workspace_private','USAGE') as anon_usage,has_schema_privilege('authenticated','alo_workspace_private','USAGE') as auth_usage",
      )
    ).rows[0];
    assert.deepEqual(schema, { anon_usage: false, auth_usage: true });
  } finally {
    await db.close();
  }
});
