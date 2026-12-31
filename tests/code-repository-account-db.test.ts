import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
test("repository preference stores only an account-owned slug and preserves the prior whitelist", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    await db.exec(
      `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid(),auth.jwt() to authenticated,anon;`,
    );
    const migrate = async (name: string) =>
      db.exec(
        await fs.readFile(
          new URL("../supabase/migrations/" + name + ".sql", import.meta.url),
          "utf8",
        ),
      );
    for (const n of [
      "20261230215300_account_preferences_sync",
      "20261230221100_account_preferences_interests_tempo",
      "20261230233100_account_preferences_life_look",
      "20261231000200_account_preferences_space_schedule",
      "20261231002100_account_preferences_dashboard_layout",
      "20261231003200_account_preferences_dock_layout",
      "20261231003900_account_preferences_game_controls",
      "20261231020350_account_preferences_game_favorites",
      "20261231024700_account_preferences_theme_favorites",
      "20261231044700_account_preferences_weight_unit",
    ])
      await migrate(n);
    const owner = async (id: string, guest = false) =>
      db.exec(
        `reset role;set role authenticated;select set_config('app.uid','${id}',false);select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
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
    const data = () =>
      db.query("select key,value,revision from public.alo_account_preferences order by key");
    const constraint = async () =>
      (
        await db.query<{ def: string }>(
          "select pg_get_constraintdef(oid) as def from pg_constraint where conrelid='public.alo_account_preferences'::regclass and conname='alo_account_preferences_value'",
        )
      ).rows[0].def;
    const beforeConstraint = await constraint();
    await owner(a);
    assert.equal(await save(a, "mira-model", "gemini-3.1-flash-lite", 0), 1);
    assert.equal(await save(a, "weight-unit", "kg", 0), 1);
    assert.equal(await save(a, "game-favorites", ["chess"], 0), 1);
    const before = (await data()).rows;
    await db.exec("reset role");
    await migrate("20261231093600_account_preferences_code_repository");
    const afterConstraint = await constraint();
    assert.equal(
      afterConstraint
        .split("\n")
        .filter((line) => !line.includes("WHEN 'alo-code-repository'"))
        .join("\n"),
      beforeConstraint,
    );
    await owner(a);
    assert.deepEqual((await data()).rows, before);
    assert.equal(await save(a, "alo-code-repository", "MyName/Private.repo", 0), 1);
    assert.equal(await save(a, "alo-code-repository", "MyName/Other", 1), 2);
    assert.equal(await save(a, "alo-code-repository", "MyName/old", 1), 0);
    for (const bad of [
      "https://github.com/MyName/Other",
      "MyName/Other?token=secret",
      "ghp_secret",
      "MyName/Other/extra",
      "MyName/..",
      "MyName/.",
      { repository: "x/y", token: "secret" },
      ["x/y"],
      null,
      "x/y\n",
    ])
      await assert.rejects(save(a, "alo-code-repository", bad, 2));
    await owner(b);
    assert.deepEqual((await data()).rows, []);
    await assert.rejects(save(a, "alo-code-repository", "Other/Repo", 2));
    assert.equal(await save(b, "alo-code-repository", "Friend/Project", 0), 1);
    await owner(a);
    assert.deepEqual(
      (
        await db.query(
          "select value from public.alo_account_preferences where key='alo-code-repository'",
        )
      ).rows,
      [{ value: "MyName/Other" }],
    );
    assert.equal(await save(a, "alo-code-repository", "", 2), 3);
    await owner(a, true);
    assert.deepEqual((await data()).rows, []);
    await assert.rejects(save(a, "alo-code-repository", "x/y", 3));
    await db.exec("reset role;set role anon");
    await assert.rejects(data());
  } finally {
    await db.close();
  }
});
