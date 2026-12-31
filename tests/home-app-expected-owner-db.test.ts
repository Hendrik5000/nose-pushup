import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

test("home-app writes remain owner-only and CAS guarded through the new invoker RPC", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001";
    const b = "00000000-0000-4000-8000-000000000002";
    const ownApp = "00000000-0000-4000-8000-000000000003";
    const otherApp = "00000000-0000-4000-8000-000000000004";
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb)
      $$;
      grant usage on schema auth to authenticated,anon;
      grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
      create table public.marketplace_apps(id uuid primary key, created_by uuid, status text);
      create table public.marketplace_app_versions(app_id uuid, version integer);
      insert into public.marketplace_apps values ('${ownApp}','${a}','published'),('${otherApp}','${b}','published');
      insert into public.marketplace_app_versions values ('${ownApp}',1),('${otherApp}',1);
      create function public.has_global_role(text) returns boolean language sql stable as $$
        select current_setting('app.admin',true)='true'
      $$;
    `);
    const migrate = (name: string) =>
      fs
        .readFile(new URL("../supabase/migrations/" + name + ".sql", import.meta.url), "utf8")
        .then((sql) => db.exec(sql));
    const owner = (id: string, guest = false, admin = false) =>
      db.exec(`
      reset role; set role authenticated;
      select set_config('app.uid','${id}',false);
      select set_config('app.jwt','{"is_anonymous":${guest}}',false);
      select set_config('app.admin','${admin}',false);
    `);
    const legacy = () =>
      db.query(
        "select * from public.write_home_app_sync_record('home_name','mira','Legacy',null,null,false,0)",
      );
    const push = (id: string, name: string | null, revision: number, deleted = false) =>
      db.query(
        "select * from public.write_home_app_sync_record_for_owner($1,'home_name','mira',$2,null,null,$3,$4)",
        [id, name, deleted, revision],
      );
    const install = (id: string, appId: string, revision: number, version = 1) =>
      db.query(
        "select * from public.write_home_app_sync_record_for_owner($1,'marketplace_install',$2,null,$3,true,false,$4)",
        [id, `marketplace:${appId}`, version, revision],
      );
    await migrate("20261107182500_home_app_account_sync");
    await owner(a);
    await legacy();
    await db.exec("reset role");
    const before = (await db.query("select * from public.home_app_sync_records")).rows;
    await migrate("20261231023500_home_app_expected_owner");
    assert.deepEqual((await db.query("select * from public.home_app_sync_records")).rows, before);
    await owner(a);
    assert.deepEqual(
      (await push(a, "New", 1)).rows.map((r) => Number((r as { revision: number }).revision)),
      [2],
    );
    assert.deepEqual((await push(a, "Stale", 1)).rows, []);
    await assert.rejects(push(b, "Wrong owner", 0));
    await assert.rejects(install(a, ownApp, 0)); // regular non-admin cannot install via sync
    await owner(a, false, true);
    await assert.rejects(install(a, otherApp, 0));
    await assert.rejects(install(a, ownApp, 0, 2));
    assert.equal((await install(a, ownApp, 0)).rows.length, 1);
    await assert.rejects(db.exec("update public.home_app_sync_records set name='Direct'"));
    await owner(b);
    await assert.rejects(push(a, "Wrong session", 2));
    assert.deepEqual((await db.query("select * from public.home_app_sync_records")).rows, []);
    assert.equal((await legacy()).rows.length, 1); // old clients retain normal authenticated compatibility
    await owner(a, true, true);
    await assert.rejects(push(a, "Guest", 2));
    await db.exec("reset role; set role anon");
    await assert.rejects(push(a, "Anon", 2));
    await owner(a);
    assert.deepEqual(
      (await push(a, null, 2, true)).rows.map((r) => (r as { deleted: boolean }).deleted),
      [true],
    );
    await db.exec("reset role");
    const roles = (
      await db.query(`
      select p.proname, p.prosecdef, has_function_privilege('anon',p.oid,'execute') as anon_exec,
        has_function_privilege('authenticated',p.oid,'execute') as auth_exec
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='public' and p.proname like 'write_home_app_sync_record%')
        or (n.nspname='alo_home_app_private' and p.proname='write_record')
      order by p.proname
    `)
    ).rows;
    assert.deepEqual(roles, [
      {
        proname: "write_home_app_sync_record",
        prosecdef: false,
        anon_exec: false,
        auth_exec: true,
      },
      {
        proname: "write_home_app_sync_record_for_owner",
        prosecdef: false,
        anon_exec: false,
        auth_exec: true,
      },
      { proname: "write_record", prosecdef: true, anon_exec: false, auth_exec: true },
    ]);
  } finally {
    await db.close();
  }
});
