import { PGlite } from "@electric-sql/pglite";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { WIDGET_CATALOG } from "../src/lib/dashboard-layout";
import { validDashboardAccountSnapshot } from "../src/lib/dashboard-account-snapshot";
test("dashboard snapshots stay exact, account-private, revision-controlled and preserve old records", async () => {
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
    await owner(a);
    assert.equal(
      await save(
        a,
        "space-schedule",
        {
          chosen: null,
          auto: false,
          school: 420,
          gym: 900,
          gaming: 1140,
          night: 1260,
        },
        0,
      ),
      1,
    );
    assert.equal(await save(a, "life-look", { frame: "frame-all", badge: "" }, 0), 1);
    const before = (
      await db.query("select key,value,revision from public.alo_account_preferences order by key")
    ).rows;
    await db.exec("reset role");
    await migrate("20261231002100_account_preferences_dashboard_layout");
    await owner(a);
    assert.deepEqual(
      (await db.query("select key,value,revision from public.alo_account_preferences order by key"))
        .rows,
      before,
    );
    const good = {
      selected: "p:custom",
      deviceLayouts: true,
      pages: [{ id: "p:custom", name: "Eigener Space", archived: false }],
      arrangements: [
        {
          page: "p:custom",
          viewport: "phone",
          items: [{ id: "news", size: "lg" }],
        },
        { page: "default", viewport: "shared", items: [] },
      ],
    };
    assert.equal(validDashboardAccountSnapshot(good), true);
    const allWidgets = {
      ...good,
      arrangements: [
        {
          page: "default",
          viewport: "wide",
          items: WIDGET_CATALOG.map(({ id, defaultSize }) => ({
            id,
            size: defaultSize,
          })),
        },
      ],
    };
    assert.equal(validDashboardAccountSnapshot(allWidgets), true);
    assert.deepEqual(
      (
        await db.query("select public.alo_valid_dashboard_snapshot($1::jsonb) as valid", [
          JSON.stringify(allWidgets),
        ])
      ).rows,
      [{ valid: true }],
    );

    assert.equal(await save(a, "dashboard-layout", good, 0), 1);
    assert.equal(await save(a, "dashboard-layout", good, 0), 0);
    for (const bad of [
      { ...good, secret: "no" },
      { ...good, selected: "p:other" },
      { ...good, pages: [{ id: "p:custom", name: "x", archived: true }] },
      { ...good, pages: [...good.pages, ...good.pages] },
      { ...good, arrangements: [...good.arrangements, ...good.arrangements] },
      {
        ...good,
        arrangements: [{ page: "p:foreign", viewport: "phone", items: [] }],
      },
      {
        ...good,
        arrangements: [
          {
            page: "default",
            viewport: "phone",
            items: [{ id: "unknown", size: "lg" }],
          },
        ],
      },
      {
        ...good,
        arrangements: [
          {
            page: "default",
            viewport: "phone",
            items: [{ id: "news", size: "lg", data: "no" }],
          },
        ],
      },
      {
        ...good,
        arrangements: [
          {
            page: "default",
            viewport: "phone",
            items: [
              { id: "news", size: "lg" },
              { id: "news", size: "md" },
            ],
          },
        ],
      },
      {
        ...good,
        arrangements: [{ page: "default", viewport: "phone", items: null }],
      },
      { ...good, pages: null },
      { ...good, deviceLayouts: "true" },
    ]) {
      assert.equal(validDashboardAccountSnapshot(bad), false);
      await assert.rejects(save(a, "dashboard-layout", bad, 1));
    }
    await owner(b);
    assert.deepEqual((await db.query("select key from public.alo_account_preferences")).rows, []);
    await assert.rejects(save(a, "dashboard-layout", good, 1));
    assert.equal(await save(b, "dashboard-layout", good, 0), 1);
    await owner(a, true);
    assert.deepEqual((await db.query("select key from public.alo_account_preferences")).rows, []);
    await assert.rejects(save(a, "dashboard-layout", good, 1));
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select key from public.alo_account_preferences"));
    await assert.rejects(db.query("select public.alo_valid_dashboard_snapshot('{}'::jsonb)"));
    await owner(a);
    assert.equal(await save(a, "dashboard-layout", { ...good, deviceLayouts: false }, 1), 2);
    assert.equal(await save(a, "dashboard-layout", good, 1), 0);
  } finally {
    await db.close();
  }
});
