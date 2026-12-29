import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = (name: string) => readFileSync(`supabase/migrations/${name}.sql`, "utf8");

test("isolated PostgreSQL: only an admin gets 20 XP for darts, once in 24 hours", async () => {
  const db = new PGlite();
  const admin = crypto.randomUUID();
  const member = crypto.randomUUID();
  const as = (role: string, id = "") =>
    db.exec(`reset role; set app.subject='${id}'; set role ${role}`);
  const claim = async () =>
    (await db.query<{ result: unknown }>("select claim_darts_match_xp() as result")).rows[0].result;
  const profile = async (id: string) => {
    await db.exec("reset role");
    return (await db.query(`select xp, level, best_count from profiles where id='${id}'`)).rows[0];
  };
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth; grant usage on schema auth to authenticated, anon;
      create function auth.uid() returns uuid language sql as
        $$ select nullif(current_setting('app.subject', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${admin}'), ('${member}');
      create table profiles(id uuid primary key, xp int, level int, best_count int,
        updated_at timestamptz);
      insert into profiles values ('${admin}', 990, 4, 77, now()), ('${member}', 50, 1, 12, now());
      create function calc_level(_xp int) returns int language sql as $$ select _xp / 100 $$;
    `);
    await db.exec(migration("20261101152000_global_admin_roles"));
    await db.exec(`insert into global_role_assignments(user_id, role_name, granted_by)
      values ('${admin}', 'admin', '${admin}')`);
    await db.exec(migration("20261227134700_darts_match_xp_claim"));

    await as("anon");
    await assert.rejects(claim(), { code: "42501" });
    await as("authenticated");
    await assert.rejects(claim(), { code: "28000" });
    await as("authenticated", member);
    await assert.rejects(claim(), { code: "42501" });
    assert.deepEqual(await profile(member), { xp: 50, level: 1, best_count: 12 });

    await as("authenticated", admin);
    assert.deepEqual(await claim(), { status: "awarded", xp_awarded: 20, xp_total: 1010 });
    assert.deepEqual(await claim(), { status: "cooldown", xp_awarded: 0 });
    for (const forged of [
      "select * from darts_xp_claims",
      "delete from darts_xp_claims",
      "update darts_xp_claims set last_claimed_at = '2000-01-01'",
    ])
      await assert.rejects(db.exec(forged), { code: "42501" });
    assert.deepEqual(await profile(admin), { xp: 1010, level: 10, best_count: 77 });

    const ago = (time: string) =>
      db.exec(
        `reset role; update darts_xp_claims set last_claimed_at = now() - interval '${time}'`,
      );
    await ago("23 hours 59 minutes");
    await as("authenticated", admin);
    assert.deepEqual(await claim(), { status: "cooldown", xp_awarded: 0 });
    await ago("24 hours 1 minute");
    await as("authenticated", admin);
    assert.deepEqual(await claim(), { status: "awarded", xp_awarded: 20, xp_total: 1030 });
  } finally {
    await db.close();
  }
});
