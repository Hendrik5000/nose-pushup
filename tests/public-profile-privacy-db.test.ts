import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const sql = (name: string) =>
  readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

test("anonymous public profiles expose only opted-in projected fields; ambiguous and private profiles stay hidden", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
      create table public.profiles (
        id uuid primary key, email text, display_name text, avatar_url text,
        level integer, xp integer, current_streak integer, longest_streak integer,
        best_count integer, battle_wins integer
      );
      alter table public.profiles enable row level security;
      create policy profiles_own on public.profiles for select to authenticated using (id = auth.uid());
      -- The actual standalone project grants SELECT to anon, but has no anon
      -- row policy. Preserve that existing grant and prove RLS still hides rows.
      grant select on public.profiles to anon, authenticated;
    `);
    await db.exec(sql("20260919121130_dbadf232-d92e-46d9-8b83-9c5c066387bf.sql"));
    await db.exec(`
      insert into public.profiles(id,email,display_name,avatar_url,level,xp,current_streak,longest_streak,best_count,battle_wins,public_slug,public_enabled) values
      ('00000000-0000-4000-8000-000000000001','private-a@example.test','Public profile','https://example.test/a.png',5,42,1,2,7,3,'visible',true),
      ('00000000-0000-4000-8000-000000000002','private-b@example.test','Hidden profile',null,7,80,2,3,8,4,'hidden',false),
      ('00000000-0000-4000-8000-000000000003','private-c@example.test','Ambiguous 1',null,1,1,1,1,1,1,'case',true),
      ('00000000-0000-4000-8000-000000000004','private-d@example.test','Ambiguous 2',null,2,2,2,2,2,2,'CASE',true);
    `);
    await db.exec(sql("20261231015202_public_profile_private_projection.sql"));
    const metadata = await db.query<{
      schema: string;
      name: string;
      definer: boolean;
      configuration: string;
      anon_execute: boolean;
      auth_execute: boolean;
    }>(`select n.nspname as schema,p.proname as name,p.prosecdef as definer,
      array_to_string(p.proconfig,',') as configuration,
      has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
      has_function_privilege('authenticated',p.oid,'EXECUTE') as auth_execute
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='public' and p.proname='public_profile') or n.nspname='alo_public_profile_private'
      order by n.nspname`);
    assert.deepEqual(
      metadata.rows.map((r) => [r.schema, r.name, r.definer, r.anon_execute, r.auth_execute]),
      [
        ["alo_public_profile_private", "lookup_profile", true, true, true],
        ["public", "public_profile", false, true, true],
      ],
    );
    assert.ok(metadata.rows.every((r) => r.configuration === 'search_path=""'));
    const before = await db.query<{ count: number }>(
      "select count(*)::int as count from public.profiles",
    );
    assert.equal(before.rows[0].count, 4);
    await db.exec("set role anon");
    const result = await db.query("select * from public.public_profile($1)", ["  VISIBLE  "]);
    assert.deepEqual(result.rows, [
      {
        display_name: "Public profile",
        avatar_url: "https://example.test/a.png",
        level: 5,
        xp: 42,
        current_streak: 1,
        longest_streak: 2,
        best_count: 7,
        battle_wins: 3,
      },
    ]);
    for (const slug of ["hidden", "case", "unknown", "", "x".repeat(61)]) {
      assert.deepEqual(
        (await db.query("select * from public.public_profile($1)", [slug])).rows,
        [],
      );
    }
    assert.deepEqual((await db.query("select email from public.profiles")).rows, []);
    await assert.rejects(
      db.query("update public.profiles set display_name='forbidden'"),
      /permission denied/i,
    );
    await db.exec("reset role");
    await db.exec("set role authenticated");
    assert.deepEqual(
      (await db.query("select display_name from public.public_profile('visible')")).rows,
      [{ display_name: "Public profile" }],
    );
    assert.deepEqual(
      (await db.query("select display_name from public.public_profile('hidden')")).rows,
      [],
    );
    await db.exec("reset role");
    const after = await db.query<{ count: number }>(
      "select count(*)::int as count from public.profiles",
    );
    assert.equal(after.rows[0].count, 4);
  } finally {
    await db.close();
  }
});
