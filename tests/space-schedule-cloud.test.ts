import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import {
  applySpaceStatePatch,
  DEFAULT_SPACES,
  parseSpaces,
  spaceAt,
  spaceScheduleFromState,
  spaceScheduleToState,
} from "../src/lib/space-schedule";
import {
  choosePreferenceSync,
  samePreference,
  validAccountPreference,
} from "../src/lib/account-preferences";

const saved = {
  chosen: "gym",
  auto: true,
  school: 420,
  gym: 900,
  gaming: 1080,
  night: 1260,
} as const;

test("Space schedule sync is an exact flat preference without device or activity data", () => {
  assert.deepEqual(spaceScheduleFromState(spaceScheduleToState(saved)), saved);
  assert.equal(validAccountPreference("space-schedule", saved), true);
  assert.equal(spaceScheduleFromState(null), null);
  assert.equal(spaceScheduleFromState({ chosen: null, auto: false, starts: {} }), null);
  for (const bad of [
    { ...saved, chosen: "unknown" },
    { ...saved, auto: 1 },
    { ...saved, gym: 1440 },
    { ...saved, gaming: 1.5 },
    { ...saved, night: -1 },
    { ...saved, school: "420" },
    { ...saved, deviceId: "test" },
    { ...saved, timezone: "Europe/Berlin" },
    { ...saved, layout: [] },
  ])
    assert.equal(validAccountPreference("space-schedule", bad), false);
  assert.equal(validAccountPreference("space-schedule", { ...saved, chosen: null }), true);
  assert.equal(samePreference(saved, { ...saved }), true);
  assert.equal(samePreference(saved, { ...saved, gym: 901 }), false);
  const remote = { key: "space-schedule" as const, value: saved, revision: 3 };
  assert.equal(choosePreferenceSync(remote, null, true), "download");
  assert.equal(
    choosePreferenceSync(remote, { value: { ...saved, gym: 901 }, baseRevision: 2 }, true),
    "conflict",
  );
});

test("schedule edits preserve other times and manual selection stops auto without altering layout", () => {
  const first = applySpaceStatePatch(DEFAULT_SPACES, { starts: { gym: 901 } })!;
  const second = applySpaceStatePatch(spaceScheduleToState(first)!, {
    starts: { night: 1300 },
    auto: true,
  })!;
  assert.equal(second.gym, 901);
  assert.equal(second.night, 1300);
  assert.equal(second.school, 420);
  const manual = applySpaceStatePatch(spaceScheduleToState(second)!, {
    chosen: "gaming",
    auto: false,
  })!;
  assert.equal(manual.chosen, "gaming");
  assert.equal(manual.auto, false);
  assert.equal(manual.night, 1300);
  assert.equal(applySpaceStatePatch(DEFAULT_SPACES, { starts: { school: -1 } }), null);
  assert.equal(spaceAt(spaceScheduleToState(second)!, new Date(2026, 11, 28, 8)), "school");
  assert.equal(spaceAt(spaceScheduleToState(second)!, new Date(2027, 0, 2, 8)), null);
  assert.equal(spaceAt(spaceScheduleToState(manual)!, new Date(2027, 0, 2, 8)), "gaming");
});

test("the verified account restores its original local schedule format, other accounts cannot read it", async () => {
  const { setAloOwner } = await import("../src/lib/alo-store");
  const { scopedStorageKey } = await import("../src/integrations/supabase/backendScope");
  const { readAccountPreference, saveAccountPreference } =
    await import("../src/lib/account-preferences-sync");
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      dispatchEvent: () => true,
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    },
  });
  try {
    setAloOwner("member-a");
    const a = scopedStorageKey("alo-spaces-v1", "member-a");
    values.set(a, JSON.stringify(spaceScheduleToState(saved)));
    assert.deepEqual(readAccountPreference("member-a", "space-schedule"), saved);
    assert.equal(
      saveAccountPreference("member-a", "space-schedule", { ...saved, auto: false }),
      true,
    );
    assert.equal(parseSpaces(values.get(a)!).auto, false);
    setAloOwner("member-b");
    assert.equal(readAccountPreference("member-b", "space-schedule"), null);
    assert.equal(readAccountPreference("member-a", "space-schedule"), null);
    assert.equal(saveAccountPreference("member-a", "space-schedule", saved), false);
  } finally {
    setAloOwner(null);
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("Space schedule migration preserves prior preferences and enforces exact rows, RLS and revisions", async () => {
  const db = new PGlite();
  try {
    const a = "00000000-0000-4000-8000-000000000001",
      b = "00000000-0000-4000-8000-000000000002";
    await db.exec(
      `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${a}'), ('${b}'); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid(),auth.jwt() to authenticated,anon;`,
    );
    const migration = async (name: string) =>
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
    ])
      await migration(name);
    async function owner(id: string, guest = false) {
      await db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${id}',false); select set_config('app.jwt','{"is_anonymous":${guest}}',false);`,
      );
    }
    async function save(id: string, key: string, value: unknown, revision: number) {
      const result = await db.query<{ revision: number | string }>(
        "select public.alo_save_account_preference($1,$2,$3::jsonb,$4) as revision",
        [id, key, JSON.stringify(value), revision],
      );
      return Number(result.rows[0].revision);
    }
    await owner(a);
    assert.equal(await save(a, "life-look", { frame: "frame-strength", badge: "" }, 0), 1);
    assert.equal(await save(a, "mira-model", "auto", 0), 1);
    const before = (
      await db.query("select key,value,revision from public.alo_account_preferences order by key")
    ).rows;
    await db.exec("reset role");
    await migration("20261231000200_account_preferences_space_schedule");
    await owner(a);
    assert.deepEqual(
      (await db.query("select key,value,revision from public.alo_account_preferences order by key"))
        .rows,
      before,
    );
    assert.equal(await save(a, "space-schedule", saved, 0), 1);
    assert.equal(await save(a, "space-schedule", { ...saved, auto: false }, 0), 0);
    for (const bad of [
      { ...saved, chosen: "unknown" },
      { ...saved, auto: "false" },
      { ...saved, gym: 1440 },
      { ...saved, night: 1.5 },
      { ...saved, school: -1 },
      { ...saved, gaming: "1080" },
      { ...saved, extra: true },
      { chosen: null, auto: false },
      { ...saved, chosen: 2 },
    ])
      await assert.rejects(save(a, "space-schedule", bad, 1));
    await owner(b);
    assert.equal((await db.query("select key from public.alo_account_preferences")).rows.length, 0);
    await assert.rejects(save(a, "space-schedule", saved, 1));
    assert.equal(await save(b, "space-schedule", { ...saved, chosen: null, auto: false }, 0), 1);
    await owner(a, true);
    assert.equal((await db.query("select key from public.alo_account_preferences")).rows.length, 0);
    await assert.rejects(save(a, "space-schedule", saved, 1));
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select key from public.alo_account_preferences"));
    await owner(a);
    assert.deepEqual(
      (
        await db.query(
          "select value from public.alo_account_preferences where key='space-schedule'",
        )
      ).rows[0],
      { value: saved },
    );
    assert.equal(await save(a, "space-schedule", { ...saved, auto: false }, 1), 2);
    await owner(b);
    assert.deepEqual(
      (
        await db.query(
          "select value from public.alo_account_preferences where key='space-schedule'",
        )
      ).rows[0],
      { value: { ...saved, chosen: null, auto: false } },
    );
  } finally {
    await db.close();
  }
});
