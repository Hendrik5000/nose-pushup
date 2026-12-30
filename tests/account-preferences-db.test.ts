import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
test("preference RLS, compare-and-set and exact payload validation on an isolated database", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    await db.exec(
      `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${a}'), ('${b}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid(),auth.jwt() to authenticated,anon;`,
    );
    await db.exec(
      await fs.readFile(
        new URL(
          "../supabase/migrations/20261230215300_account_preferences_sync.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    async function owner(id: string, guest = false) {
      await db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    }
    async function save(id: string, key: string, value: unknown, revision: number) {
      const res = await db.query<{ revision: number | string }>(
        "select public.alo_save_account_preference($1,$2,$3::jsonb,$4) as revision",
        [id, key, JSON.stringify(value), revision],
      );
      return Number(res.rows[0].revision);
    }
    await owner(a);
    assert.equal(await save(a, "mira-model", "openrouter/free", 0), 1);
    assert.equal(await save(a, "mira-model", "auto", 0), 0);
    assert.equal(await save(a, "mira-model", "auto", 1), 2);
    assert.equal(await save(a, "mira-model", "openrouter/free", 1), 0);
    assert.equal(
      await save(
        a,
        "profile-look",
        { banner: "own", frame: true, place: 50, picture: "data:image/jpeg;base64,AAAA" },
        0,
      ),
      1,
    );
    await assert.rejects(
      save(a, "mira-reply", { length: "short", language: "de", apiKey: "dummy" }, 0),
    );
    await assert.rejects(
      save(
        a,
        "profile-look",
        { banner: "own", frame: true, place: 50, picture: "javascript:abc" },
        1,
      ),
    );
    await assert.rejects(save(a, "mira-gemini-mode", "openrouter/free", 0));
    await owner(b);
    assert.equal((await db.query("select * from public.alo_account_preferences")).rows.length, 0);
    await assert.rejects(save(a, "mira-model", "auto", 2));
    assert.equal(await save(b, "mira-model", "auto", 0), 1);
    await owner(a, true);
    assert.equal((await db.query("select * from public.alo_account_preferences")).rows.length, 0);
    await assert.rejects(save(a, "mira-model", "auto", 2));
    await db.exec("reset role; set role anon;");
    await assert.rejects(db.query("select * from public.alo_account_preferences"));
    await db.exec("reset role");
    assert.equal(
      (await db.query<{ n: number }>("select count(*) as n from public.alo_account_preferences"))
        .rows[0].n,
      3,
    );
  } finally {
    await db.close();
  }
});
