import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const sql = readFileSync(
  new URL("../docs/security/supabase-cutover/openrouter-free-budget.sql", import.meta.url),
  "utf8",
);
const a = "11000000-0000-4000-8000-000000000001";
const b = "11000000-0000-4000-8000-000000000002";
const guest = "11000000-0000-4000-8000-000000000003";
const sa = "22000000-0000-4000-8000-000000000001";
const sb = "22000000-0000-4000-8000-000000000002";
const sg = "22000000-0000-4000-8000-000000000003";

test("shared OpenRouter Free budget has a hard daily limit, atomic minute cap and no client grants", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
   CREATE SCHEMA auth;
   CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean);
   CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
   INSERT INTO auth.users VALUES ('${a}',false),('${b}',false),('${guest}',true);
   INSERT INTO auth.sessions VALUES ('${sa}','${a}',NULL),('${sb}','${b}',NULL),('${sg}','${guest}',NULL);
  `);
    await db.exec(sql);
    const reserve = async (u: string, s: string) =>
      (
        await db.query<{ v: { allowed: boolean; reason?: string; remaining: number } }>(
          "SELECT public.alo_openrouter_free_reserve($1,$2) AS v",
          [u, s],
        )
      ).rows[0].v;
    await db.exec("SET ROLE authenticated");
    await assert.rejects(reserve(a, sa));
    await db.exec("RESET ROLE; SET ROLE service_role");
    await assert.rejects(reserve(a, sb));
    await assert.rejects(reserve(guest, sg));
    for (let i = 0; i < 20; i++)
      assert.equal((await reserve(i % 2 ? a : b, i % 2 ? sa : sb)).allowed, true);
    assert.deepEqual(await reserve(a, sa), { allowed: false, reason: "minute", remaining: 30 });
    await db.exec(
      "RESET ROLE; UPDATE public.alo_openrouter_free_budget SET minute_utc=now()-interval '1 minute'; SET ROLE service_role;",
    );
    for (let i = 0; i < 20; i++) assert.equal((await reserve(a, sa)).allowed, true);
    await db.exec(
      "RESET ROLE; UPDATE public.alo_openrouter_free_budget SET minute_utc=now()-interval '1 minute'; SET ROLE service_role;",
    );
    for (let i = 0; i < 10; i++) assert.equal((await reserve(b, sb)).allowed, true);
    assert.deepEqual(await reserve(a, sa), { allowed: false, reason: "daily", remaining: 0 });
    assert.equal(
      (
        await db.query<{ v: { remaining: number } }>(
          "SELECT public.alo_openrouter_free_status($1,$2) AS v",
          [b, sb],
        )
      ).rows[0].v.remaining,
      0,
    );
    await db.exec(
      "RESET ROLE; UPDATE public.alo_openrouter_free_budget SET day_utc=(now() AT TIME ZONE 'UTC')::date-1,minute_utc=now()-interval '1 minute'; SET ROLE service_role;",
    );
    assert.deepEqual(await reserve(b, sb), { allowed: true, remaining: 49 });
    await db.exec(
      "RESET ROLE; DELETE FROM auth.sessions WHERE id='" + sa + "'; SET ROLE service_role;",
    );
    await assert.rejects(reserve(a, sa));
  } finally {
    await db.close();
  }
});
