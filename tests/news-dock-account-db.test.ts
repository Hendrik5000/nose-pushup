import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { test } from "node:test";
import { parseCloudPreferenceRows } from "../src/lib/account-preferences";
import { DOCK_ACCOUNT_APP_IDS, validDockAccountSnapshot } from "../src/lib/dock-account-snapshot";

const legacy = {
  pins: ["mira", "nexus"],
  folders: [],
  profiles: { separate: false, phone: null, wide: null, named: [] },
};
const news = {
  pins: ["folder:1", "news"],
  folders: [{ id: "folder:1", label: "Alle Apps", apps: [...DOCK_ACCOUNT_APP_IDS, "news"] }],
  profiles: {
    separate: true,
    phone: ["news"],
    wide: ["folder:1"],
    named: [{ id: "p:reading", name: "Lesen", pins: ["news"] }],
  },
};
const key = "dock-layout-news-v2";

test("versioned News-Dock migration preserves old clients and rows, validates strictly and uses existing owner CAS/RLS", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002";
  try {
    await db.exec(
      `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${a}'), ('${b}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid(),auth.jwt() to authenticated,anon;`,
    );
    const migrations = (await fs.readdir(new URL("../supabase/migrations/", import.meta.url)))
      .filter((name) => /^\d{14}_account_preferences_.+\.sql$/.test(name))
      .sort();
    const migrate = async (name: string) =>
      db.exec(
        await fs.readFile(new URL("../supabase/migrations/" + name, import.meta.url), "utf8"),
      );
    assert.ok(migrations.includes("20261231093600_account_preferences_code_repository.sql"));
    assert.equal(
      migrations.some((name) => name.includes("news_dock_v2")),
      false,
    );
    for (const name of migrations) await migrate(name);
    const owner = (id: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const save = async (id: string, prefKey: string, value: unknown, rev: number) =>
      Number(
        (
          await db.query<{ revision: number | string }>(
            "select public.alo_save_account_preference($1,$2,$3::jsonb,$4) as revision",
            [id, prefKey, JSON.stringify(value), rev],
          )
        ).rows[0].revision,
      );
    const rows = async () =>
      (
        await db.query("select key,value,revision from public.alo_account_preferences order by key")
      ).rows.map((row) => ({ ...row, revision: Number(row.revision) }));
    await owner(a);
    assert.equal(await save(a, "dock-layout", legacy, 0), 1);
    assert.equal(await save(a, "mira-model", "auto", 0), 1);
    const before = await rows();
    await assert.rejects(save(a, key, news, 0));
    await db.exec("reset role");
    // Deliberately outside automatic migration deployment. Apply only to this synthetic DB.
    await db.exec(
      await fs.readFile(
        new URL("../docs/security/supabase-cutover/news-dock-v2.sql", import.meta.url),
        "utf8",
      ),
    );
    await owner(a);
    assert.deepEqual(await rows(), before);
    assert.equal(validDockAccountSnapshot(news), false);
    await assert.rejects(save(a, "dock-layout", news, 1));
    assert.equal(await save(a, key, news, 0), 1);
    assert.equal(await save(a, key, news, 0), 0);
    const currentRows = await rows();
    // The deployed old client ignores unknown keys; all of its known preferences stay readable.
    assert.deepEqual(parseCloudPreferenceRows(currentRows), parseCloudPreferenceRows(before));
    assert.equal(await save(a, "dock-layout", { ...legacy, pins: ["mira"] }, 1), 2);
    assert.deepEqual((await rows()).find((row) => row.key === key)?.value, news);
    assert.equal(await save(a, key, { ...news, pins: ["news"] }, 1), 2);
    assert.equal(await save(a, key, news, 1), 0);
    for (const bad of [
      { ...news, pins: ["https://example.test"] },
      { ...news, pins: ["news", "news"] },
      { ...news, unexpected: true },
      { ...news, folders: [{ id: "folder:1", label: "Lesen", apps: ["admin"] }] },
      { ...news, profiles: { ...news.profiles, wide: ["folder:404"] } },
    ])
      await assert.rejects(save(a, key, bad, 2));
    await owner(b);
    assert.deepEqual(await rows(), []);
    await assert.rejects(save(a, key, news, 2));
    await assert.rejects(
      db.query(
        "insert into public.alo_account_preferences(user_id,key,value) values ($1,$2,$3::jsonb)",
        [a, key, JSON.stringify(news)],
      ),
    );
    assert.equal(await save(b, key, news, 0), 1);
    await owner(a, true);
    assert.deepEqual(await rows(), []);
    await assert.rejects(save(a, key, news, 2));
    await assert.rejects(
      db.query(
        "insert into public.alo_account_preferences(user_id,key,value) values ($1,$2,$3::jsonb)",
        [a, key, JSON.stringify(news)],
      ),
    );
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select key from public.alo_account_preferences"));
    await assert.rejects(db.query("select public.alo_valid_news_dock_snapshot('{}'::jsonb)"));
    await owner(a);
    assert.deepEqual((await rows()).find((row) => row.key === key)?.value, {
      ...news,
      pins: ["news"],
    });
  } finally {
    await db.close();
  }
});
