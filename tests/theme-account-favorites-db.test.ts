import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { THEMES } from "../src/lib/theme";
test("theme favorite allowlist preserves all earlier account data, revisions and access boundaries", async () => {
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
      "20261231003200_account_preferences_dock_layout",
      "20261231003900_account_preferences_game_controls",
      "20261231020350_account_preferences_game_favorites",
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
    const old = {
      pins: ["mira"],
      folders: [],
      profiles: { separate: false, phone: null, wide: null, named: [] },
    };
    await owner(a);
    assert.equal(await save(a, "dock-layout", old, 0), 1);
    assert.equal(await save(a, "mira-model", "auto", 0), 1);
    const controls = { showHints: true, reduceMenuMotion: false };
    assert.equal(await save(a, "game-controls:chess", controls, 0), 1);
    assert.equal(await save(a, "game-favorites", ["chess"], 0), 1);
    const before = (
      await db.query("select key,value,revision from public.alo_account_preferences order by key")
    ).rows;
    await db.exec("reset role");
    await migrate("20261231024700_account_preferences_theme_favorites");
    await owner(a);
    assert.deepEqual(
      (await db.query("select key,value,revision from public.alo_account_preferences order by key"))
        .rows,
      before,
    );
    assert.equal(
      await save(
        a,
        "theme-favorites",
        THEMES.map((theme) => theme.id),
        0,
      ),
      1,
    );
    assert.equal(await save(a, "theme-favorites", ["mono"], 1), 2);
    assert.equal(await save(a, "theme-favorites", ["rose"], 1), 0);
    for (const bad of [
      ["mono", "mono"],
      ["darts"],
      ["unknown"],
      ["secret"],
      ["mono", 42],
      { favorites: ["mono"], sessionCounts: { chess: 42 } },
      null,
    ])
      await assert.rejects(save(a, "theme-favorites", bad, 2));
    assert.deepEqual(
      (
        await db.query(
          "select value from public.alo_account_preferences where key='theme-favorites'",
        )
      ).rows,
      [{ value: ["mono"] }],
    );
    assert.deepEqual(
      (
        await db.query(
          "select value from public.alo_account_preferences where key='game-controls:chess'",
        )
      ).rows,
      [{ value: controls }],
    );
    await owner(b);
    assert.deepEqual((await db.query("select key from public.alo_account_preferences")).rows, []);
    await assert.rejects(save(a, "theme-favorites", ["solar"], 2));
    assert.equal(await save(b, "theme-favorites", [], 0), 1);
    await owner(a, true);
    assert.deepEqual((await db.query("select key from public.alo_account_preferences")).rows, []);
    await assert.rejects(save(a, "theme-favorites", ["solar"], 2));
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select key from public.alo_account_preferences"));
    await assert.rejects(save(a, "theme-favorites", [], 2));
  } finally {
    await db.close();
  }
});
