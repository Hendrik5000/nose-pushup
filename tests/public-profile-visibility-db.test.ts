import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = (name: string) =>
  readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

test("profile sharing is owner-only and revocable without broad profile UPDATE grants", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      grant usage on schema auth to authenticated,anon;
      create table public.profiles(id uuid primary key, email text, display_name text, avatar_url text,
        level integer,xp integer,current_streak integer,longest_streak integer,best_count integer,battle_wins integer);
      alter table public.profiles enable row level security;
      create policy profiles_own on public.profiles for select to authenticated using (id=auth.uid());
      grant select on public.profiles to anon,authenticated;
    `);
    await db.exec(sql("20260919121130_dbadf232-d92e-46d9-8b83-9c5c066387bf.sql"));
    await db.exec(sql("20261231015202_public_profile_private_projection.sql"));
    await db.exec(`
      insert into public.profiles(id,email,display_name,avatar_url,level,xp,current_streak,longest_streak,best_count,battle_wins) values
      ('${a}','a@example.test','A',null,2,42,1,1,1,1),
      ('${b}','b@example.test','B',null,3,100,2,2,2,2);
    `);
    await db.exec(sql("20261231022548_public_profile_visibility_guard.sql"));
    const owner = (id: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const save = (id: string, slug: string | null, enabled: boolean) =>
      db.query("select * from public.alo_save_public_profile_visibility($1,$2,$3)", [
        id,
        slug,
        enabled,
      ]);
    await owner(a);
    await assert.rejects(save(b, "other-account", true), /registered account/i);
    await assert.rejects(save(a, "OverUppercase", true), /invalid profile address/i);
    await assert.rejects(save(a, "x", true), /invalid profile address/i);
    await assert.rejects(db.query("update public.profiles set xp=9999"), /permission denied/i);
    assert.deepEqual((await save(a, "my-public-profile", true)).rows, [
      { public_slug: "my-public-profile", public_enabled: true },
    ]);
    await db.exec("reset role; set role anon");
    assert.deepEqual(
      (await db.query("select display_name,xp from public.public_profile('my-public-profile')"))
        .rows,
      [{ display_name: "A", xp: 42 }],
    );
    await assert.rejects(save(a, null, false), /permission denied/i);
    await owner(b);
    await assert.rejects(save(b, "my-public-profile", true), /already exists/i);
    assert.deepEqual((await save(b, "my-private-address", false)).rows, [
      { public_slug: "my-private-address", public_enabled: false },
    ]);
    assert.deepEqual(
      (await db.query("select * from public.public_profile('my-private-address')")).rows,
      [],
    );
    await owner(a, true);
    await assert.rejects(save(a, null, false), /registered account/i);
    await owner(a);
    assert.deepEqual((await save(a, null, false)).rows, [
      { public_slug: "my-public-profile", public_enabled: false },
    ]);
    await db.exec("reset role; set role anon");
    assert.deepEqual(
      (await db.query("select * from public.public_profile('my-public-profile')")).rows,
      [],
    );
    await db.exec("reset role");
    assert.deepEqual(
      (await db.query("select xp,display_name from public.profiles order by id")).rows,
      [
        { xp: 42, display_name: "A" },
        { xp: 100, display_name: "B" },
      ],
    );
    // Even an existing malformed legacy address cannot prevent revocation.
    await db.exec(
      `update public.profiles set public_slug='!!!',public_enabled=true where id='${a}'`,
    );
    await owner(a);
    assert.deepEqual((await save(a, null, false)).rows, [
      { public_slug: "!!!", public_enabled: false },
    ]);
  } finally {
    await db.close();
  }
});
