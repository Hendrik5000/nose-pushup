import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { DOCK_ACCOUNT_APP_IDS, validDockAccountSnapshot } from "../src/lib/dock-account-snapshot";
test("dock snapshot SQL validates all catalog entries, preserves earlier rows, isolates accounts and CAS", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    await db.exec(
      `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${a}'), ('${b}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid(),auth.jwt() to authenticated,anon;`,
    );
    const migrate = async (name: string) =>
      db.exec(
        await fs.readFile(
          new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
          "utf8",
        ),
      );
    for (const name of [
      "20261230215300_account_preferences_sync",
      "20261230221100_account_preferences_interests_tempo",
      "20261230233100_account_preferences_life_look",
      "20261231000200_account_preferences_space_schedule",
      "20261231002100_account_preferences_dashboard_layout",
    ])
      await migrate(name);
    const owner = async (id: string, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    const save = async (id: string, key: string, value: unknown, rev: number) =>
      Number(
        (
          await db.query<{ revision: number | string }>(
            "select public.alo_save_account_preference($1,$2,$3::jsonb,$4) as revision",
            [id, key, JSON.stringify(value), rev],
          )
        ).rows[0].revision,
      );
    const old = { selected: "default", deviceLayouts: false, pages: [], arrangements: [] };
    await owner(a);
    assert.equal(await save(a, "dashboard-layout", old, 0), 1);
    assert.equal(await save(a, "mira-model", "auto", 0), 1);
    const before = (
      await db.query("select key,value,revision from public.alo_account_preferences order by key")
    ).rows;
    await db.exec("reset role");
    await migrate("20261231003200_account_preferences_dock_layout");
    await owner(a);
    assert.deepEqual(
      (await db.query("select key,value,revision from public.alo_account_preferences order by key"))
        .rows,
      before,
    );
    const good = {
      pins: ["folder:1", "mira"],
      folders: [{ id: "folder:1", label: "Alle Apps", apps: [...DOCK_ACCOUNT_APP_IDS] }],
      profiles: {
        separate: true,
        phone: ["mira"],
        wide: ["folder:1"],
        named: [{ id: "p:test", name: "Nacht", pins: [] }],
      },
    };
    assert.equal(validDockAccountSnapshot(good), true);
    assert.equal(await save(a, "dock-layout", good, 0), 1);
    assert.equal(await save(a, "dock-layout", good, 0), 0);
    for (const bad of [
      { ...good, pins: ["folder:404"] },
      { ...good, pins: ["https://example.test"] },
      { ...good, pins: ["mira", "mira"] },
      { ...good, pins: null },
      { ...good, secret: "no" },
      { ...good, folders: [...good.folders, ...good.folders] },
      { ...good, folders: [{ id: "folder:1", label: " ", apps: ["games"] }] },
      { ...good, folders: [{ id: "folder:1", label: "ok", apps: ["games", "games"] }] },
      { ...good, folders: [{ id: "folder:1", label: "ok", apps: ["folder:2"] }] },
      { ...good, profiles: { ...good.profiles, wide: ["folder:404"] } },
      {
        ...good,
        profiles: { ...good.profiles, named: [...good.profiles.named, ...good.profiles.named] },
      },
      { ...good, profiles: { ...good.profiles, admin: true } },
      {
        ...good,
        profiles: { ...good.profiles, named: [{ id: "p:test", name: "Nacht", pins: null }] },
      },
    ]) {
      assert.equal(validDockAccountSnapshot(bad), false);
      await assert.rejects(save(a, "dock-layout", bad, 1));
    }
    await owner(b);
    assert.deepEqual((await db.query("select key from public.alo_account_preferences")).rows, []);
    await assert.rejects(save(a, "dock-layout", good, 1));
    assert.equal(await save(b, "dock-layout", good, 0), 1);
    await owner(a, true);
    assert.deepEqual((await db.query("select key from public.alo_account_preferences")).rows, []);
    await assert.rejects(save(a, "dock-layout", good, 1));
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select key from public.alo_account_preferences"));
    await assert.rejects(db.query("select public.alo_valid_dock_snapshot('{}'::jsonb)"));
    await owner(a);
    assert.equal(await save(a, "dock-layout", { ...good, pins: [] }, 1), 2);
    assert.equal(await save(a, "dock-layout", good, 1), 0);
  } finally {
    await db.close();
  }
});
