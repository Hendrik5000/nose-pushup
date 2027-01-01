import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const a = "10000000-0000-4000-8000-000000000001";
const b = "10000000-0000-4000-8000-000000000002";
const guest = "10000000-0000-4000-8000-000000000003";
const sa = "20000000-0000-4000-8000-000000000001";
const sb = "20000000-0000-4000-8000-000000000002";
const sg = "20000000-0000-4000-8000-000000000003";
const sa2 = "20000000-0000-4000-8000-000000000004";
const expired = "20000000-0000-4000-8000-000000000005";
const original = [a, sa, "anthropic", "synthetic-claude", "a".repeat(64), "tariff-v1", 515, 512];
const queryIssue = "select * from public.mira_paid_quote_issue($1,$2,$3,$4,$5,$6,$7,$8)";
const queryClaim = "select public.mira_paid_quote_consume($1,$2,$3,$4,$5,$6,$7,$8,$9) as consumed";

test("staged paid quote migration enforces real SQL grants, account/session boundaries, opt-in and at-most-once consume", async () => {
  const db = new PGlite();
  const exec = (sql: string) => db.exec(sql);
  const query = async (sql: string, params: unknown[] = []) =>
    (await db.query<Record<string, unknown>>(sql, params)).rows;
  const issue = async (args = original) => (await query(queryIssue, args))[0];
  const claim = async (id: unknown, args = original) =>
    (await query(queryClaim, [id, ...args]))[0]?.consumed;
  try {
    await exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY, is_anonymous boolean NOT NULL DEFAULT false);
      INSERT INTO auth.users VALUES ('${a}',false), ('${b}',false), ('${guest}',true);
      CREATE TABLE auth.sessions(id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, not_after timestamptz);
      INSERT INTO auth.sessions VALUES ('${sa}','${a}',NULL),('${sb}','${b}',NULL),('${sg}','${guest}',NULL),('${sa2}','${a}',NULL),('${expired}','${a}',now()-interval '1 minute');
      CREATE SCHEMA vault;
      REVOKE ALL ON SCHEMA vault FROM PUBLIC, anon, authenticated, service_role;
      CREATE TABLE vault.secrets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), fixture_value text NOT NULL);
      CREATE VIEW vault.decrypted_secrets AS SELECT id, fixture_value AS decrypted_secret FROM vault.secrets;
      CREATE FUNCTION vault.create_secret(p_value text) RETURNS uuid LANGUAGE sql AS
        $$ INSERT INTO vault.secrets(fixture_value) VALUES(p_value) RETURNING id $$;
      CREATE FUNCTION vault.update_secret(p_secret uuid,p_value text) RETURNS void LANGUAGE sql AS
        $$ UPDATE vault.secrets SET fixture_value=p_value WHERE id=p_secret $$;
      REVOKE ALL ON ALL TABLES IN SCHEMA vault FROM PUBLIC, anon, authenticated, service_role;
      REVOKE ALL ON ALL FUNCTIONS IN SCHEMA vault FROM PUBLIC, anon, authenticated, service_role;
    `);
    const path = "docs/security/supabase-cutover/";
    await exec(
      readFileSync(path + "account-keyring.sql", "utf8").replace(
        "create extension if not exists supabase_vault with schema vault;",
        "-- Vault fixture only.",
      ),
    );
    await exec(readFileSync(path + "account-keyring-session.sql", "utf8"));
    await exec(readFileSync(path + "mira-paid-quotes.sql", "utf8"));

    for (const role of ["anon", "authenticated"]) {
      await exec("set role " + role);
      await assert.rejects(issue(), /permission denied/);
      await assert.rejects(claim(a), /permission denied/);
      await assert.rejects(
        query("select * from alo_mira_keyring.paid_quotes"),
        /permission denied/,
      );
      await assert.rejects(
        query("select * from alo_mira_keyring.paid_provider_opt_ins"),
        /permission denied/,
      );
      await exec("reset role");
    }
    await exec("set role service_role");
    await assert.rejects(query("select * from alo_mira_keyring.paid_quotes"), /permission denied/);
    await assert.rejects(
      query("select * from alo_mira_keyring.paid_provider_opt_ins"),
      /permission denied/,
    );
    await assert.rejects(issue(), /opt-in required/);
    await exec("reset role");
    // Fixture-only owner inserts express explicit opt-in independently of the real disabled adapter.
    await query(
      "insert into alo_mira_keyring.paid_provider_opt_ins values ($1,'anthropic',true),($2,'anthropic',true),($3,'anthropic',true)",
      [a, b, guest],
    );
    await exec("set role service_role");
    for (const args of [
      [a, sb, ...original.slice(2)],
      [a, expired, ...original.slice(2)],
      [guest, sg, ...original.slice(2)],
      [a, sa, "openai", ...original.slice(3)],
    ])
      await assert.rejects(issue(args), /session required|opt-in required/);
    await assert.rejects(issue([...original.slice(0, 6), 2_000_001, 512]), /check constraint/);
    const q = await issue();
    assert.equal(typeof q.quote_id, "string");
    for (const args of [
      [b, sb, ...original.slice(2)],
      [a, sa2, ...original.slice(2)],
      [...original.slice(0, 3), "foreign-model", ...original.slice(4)],
      [...original.slice(0, 4), "b".repeat(64), ...original.slice(5)],
      [...original.slice(0, 5), "tariff-v2", ...original.slice(6)],
      [...original.slice(0, 6), 516, 512],
      [...original.slice(0, 7), 513],
    ])
      assert.equal(await claim(q.quote_id, args), false);
    await exec("reset role");
    await query(
      "update alo_mira_keyring.paid_provider_opt_ins set opted_in=false where account_id=$1",
      [a],
    );
    await exec("set role service_role");
    assert.equal(await claim(q.quote_id), false);
    await exec("reset role");
    await query(
      "update alo_mira_keyring.paid_provider_opt_ins set opted_in=true where account_id=$1",
      [a],
    );
    await exec("set role service_role");
    const results = await Promise.all(Array.from({ length: 5 }, () => claim(q.quote_id)));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await claim(q.quote_id), false);
    const old = await issue();
    await exec("reset role");
    await query(
      "update alo_mira_keyring.paid_quotes set issued_at=clock_timestamp()-interval '3 minutes', expires_at=clock_timestamp()-interval '2 minutes' where quote_id=$1",
      [old.quote_id],
    );
    await exec("set role service_role");
    assert.equal(await claim(old.quote_id), false);
    const revoked = await issue();
    await exec("reset role");
    await query("delete from auth.sessions where id=$1", [sa]);
    await exec("set role service_role");
    assert.equal(await claim(revoked.quote_id), false);
  } finally {
    await db.close();
  }
});
