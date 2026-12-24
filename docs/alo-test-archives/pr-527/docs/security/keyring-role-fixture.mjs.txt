import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();
const a = "160070f0-bfb3-47b6-9a15-4d8a85e03fa5";
const b = "c376e58e-d48a-43cf-b28e-2c358d604eef";
const absent = "dbbc9687-dc7e-41d4-8e42-bc5ca95425af";
const exec = (sql) => db.exec(sql);
const query = async (sql, params = []) => (await db.query(sql, params)).rows;
const save = (user, provider, key) =>
  query("SELECT public.mira_account_key_save($1,$2,$3)", [user, provider, key]);
const use = async (user, provider) =>
  (await query("SELECT public.mira_account_key_use($1,$2) AS value", [user, provider]))[0].value;
const remove = (user, provider) =>
  query("SELECT public.mira_account_key_delete($1,$2)", [user, provider]);
const status = (user) => query("SELECT * FROM public.mira_account_key_status($1)", [user]);
try {
  // Shape-only stand-in for Vault. The synthetic values are NOT encrypted. Never use real keys.
  // This tests PostgreSQL grants, transactions, exact identity/provider and cleanup, not Vault crypto.
  await exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    INSERT INTO auth.users VALUES ('${a}'), ('${b}');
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
  const path =
    process.env.ALO_KEYRING_SOURCE_FILE ??
    new URL("../../supabase/migrations/20261220002500_mira_account_keyring.sql", import.meta.url);
  const original = readFileSync(path, "utf8");
  const marker = "create extension if not exists supabase_vault with schema vault;";
  assert.equal(original.split(marker).length, 2, "expected one extension installation statement");
  // Only the extension installation line is replaced since PGlite cannot provide Vault.
  await exec(original.replace(marker, "-- Vault API-shaped fixture is already installed locally."));

  for (const role of ["anon", "authenticated"]) {
    await exec("SET ROLE " + role);
    await assert.rejects(() => status(a), /permission denied/);
    await assert.rejects(() => save(a, "google", "fixture-a"), /permission denied/);
    await assert.rejects(() => use(a, "google"), /permission denied/);
    await assert.rejects(() => remove(a, "google"), /permission denied/);
    await assert.rejects(
      () => query("SELECT * FROM alo_mira_keyring.account_keys"),
      /permission denied/,
    );
    await assert.rejects(() => query("SELECT * FROM vault.decrypted_secrets"), /permission denied/);
    await exec("RESET ROLE");
  }

  await exec("SET ROLE service_role");
  assert.deepEqual(await status(a), []);
  await save(a, "google", "fixture-a");
  await save(b, "google", "fixture-b");
  await save(a, "openrouter", "fixture-router");
  const states = await status(a);
  assert.deepEqual(
    states.map((row) => row.provider),
    ["google", "openrouter"],
  );
  assert.ok(states.every((row) => Object.keys(row).sort().join() === "provider,updated_at"));
  assert.equal(await use(a, "google"), "fixture-a");
  assert.equal(await use(b, "google"), "fixture-b");
  assert.equal(await use(a, "openrouter"), "fixture-router");
  assert.equal(await use(b, "openrouter"), null);
  await assert.rejects(() => save(a, "other", "fixture-x"), /Invalid provider credential/);
  await assert.rejects(() => save(a, "google", "fixture\ninvalid"), /Invalid provider credential/);
  await assert.rejects(() => save(absent, "google", "fixture-orphan"), /foreign key/);
  await exec("RESET ROLE");
  assert.deepEqual(await query("SELECT count(*)::int AS n FROM vault.secrets"), [{ n: 3 }]);
  const old = (
    await query(
      "SELECT secret_id FROM alo_mira_keyring.account_keys WHERE account_id=$1 AND provider='google'",
      [a],
    )
  )[0].secret_id;
  await exec("SET ROLE service_role");
  await save(a, "google", "fixture-rotated");
  assert.equal(await use(a, "google"), "fixture-rotated");
  assert.equal(await use(b, "google"), "fixture-b");
  await exec("RESET ROLE");
  assert.deepEqual(
    await query(
      "SELECT secret_id FROM alo_mira_keyring.account_keys WHERE account_id=$1 AND provider='google'",
      [a],
    ),
    [{ secret_id: old }],
  );
  assert.deepEqual(await query("SELECT count(*)::int AS n FROM vault.secrets"), [{ n: 3 }]);
  await exec("SET ROLE service_role");
  await remove(a, "google");
  await remove(a, "google");
  assert.equal(await use(a, "google"), null);
  assert.equal(await use(a, "openrouter"), "fixture-router");
  assert.equal(await use(b, "google"), "fixture-b");
  await exec("RESET ROLE");
  assert.deepEqual(await query("SELECT id FROM vault.secrets WHERE id=$1", [old]), []);
  await query("DELETE FROM auth.users WHERE id=$1", [b]);
  assert.deepEqual(await query("SELECT count(*)::int AS n FROM vault.secrets"), [{ n: 1 }]);
  await exec("SET ROLE service_role");
  assert.deepEqual(await status(b), []);
  assert.equal(await use(b, "google"), null);
  await exec("RESET ROLE");
  console.log(
    "PASS: anonymous/authenticated RPCs and table reads denied; service-only exact account/provider, status-only metadata, invalid input, orphan rollback, rotation, deletion, repeat delete and account cascade. Vault is a mock, NOT encryption verification.",
  );
} finally {
  await db.close();
}
