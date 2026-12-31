import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

test("Alo Code GitHub vault: owner, exact repo, active session and connection generation", async () => {
  const db = new PGlite();
  const a = "160070f0-bfb3-47b6-9a15-4d8a85e03fa5";
  const b = "c376e58e-d48a-43cf-b28e-2c358d604eef";
  const guest = "40000000-0000-4000-8000-000000000001";
  const sa = "51000000-0000-4000-8000-000000000001";
  const sb = "51000000-0000-4000-8000-000000000002";
  const sg = "51000000-0000-4000-8000-000000000003";
  const exec = (sql: string) => db.exec(sql);
  const query = async (sql: string, params: unknown[] = []) =>
    (await db.query<Record<string, unknown>>(sql, params)).rows;
  const tokenA = "github_pat_AAAAAAAAAAAAAAAAAAAAAAAAA";
  const tokenB = "github_pat_BBBBBBBBBBBBBBBBBBBBBBBBB";
  const status = (user: string, session: string) =>
    query("select * from public.alo_code_github_status($1,$2)", [user, session]);
  const save = async (
    user: string,
    session: string,
    repository: string,
    token: string,
    expected: unknown,
  ) =>
    (
      await query("select public.alo_code_github_save($1,$2,$3,$4,$5) as id", [
        user,
        session,
        repository,
        token,
        expected,
      ])
    )[0].id;
  const use = async (user: string, session: string, repository: string, connection: unknown) =>
    (
      await query("select public.alo_code_github_use($1,$2,$3,$4) as value", [
        user,
        session,
        repository,
        connection,
      ])
    )[0].value;
  const remove = (user: string, session: string, connection: unknown) =>
    query("select public.alo_code_github_delete($1,$2,$3)", [user, session, connection]);
  try {
    // Shape-only stand-in for Vault. The synthetic values are NOT encrypted. Never use real keys.
    // This tests PostgreSQL grants, transactions, exact identity/provider and cleanup, not Vault crypto.
    await exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, is_anonymous boolean NOT NULL DEFAULT false);
    INSERT INTO auth.users(id) VALUES ('${a}'), ('${b}');
    INSERT INTO auth.users VALUES ('${guest}',true);
    CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,not_after timestamptz);
    INSERT INTO auth.sessions VALUES ('${sa}','${a}',NULL),('${sb}','${b}',NULL),('${sg}','${guest}',NULL);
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
    const path = new URL("../docs/security/supabase-cutover/account-keyring.sql", import.meta.url);
    const original = readFileSync(path, "utf8");
    const marker = "create extension if not exists supabase_vault with schema vault;";
    assert.equal(original.split(marker).length, 2, "expected one extension installation statement");
    // Only the extension installation line is replaced since PGlite cannot provide Vault.
    await exec(
      original.replace(marker, "-- Vault API-shaped fixture is already installed locally."),
    );
    await exec(
      readFileSync(
        new URL("../docs/security/supabase-cutover/account-keyring-session.sql", import.meta.url),
        "utf8",
      ),
    );

    await exec(
      readFileSync(
        new URL("../docs/security/supabase-cutover/alo-code-github-vault.sql", import.meta.url),
        "utf8",
      ),
    );
    for (const role of ["anon", "authenticated"]) {
      await exec("set role " + role);
      await assert.rejects(() => status(a, sa), /permission denied/);
      await assert.rejects(() => save(a, sa, "alex/app", tokenA, null), /permission denied/);
      await assert.rejects(() => use(a, sa, "alex/app", sa), /permission denied/);
      await assert.rejects(() => remove(a, sa, sa), /permission denied/);
      await assert.rejects(
        () => query("select * from alo_mira_keyring.code_github_connections"),
        /permission denied/,
      );
      await assert.rejects(
        () => query("select * from vault.decrypted_secrets"),
        /permission denied/,
      );
      await exec("reset role");
    }
    await exec("set role service_role");
    assert.deepEqual(await status(a, sa), []);
    const idA = await save(a, sa, "alex/app", tokenA, null);
    const idB = await save(b, sb, "other/app", tokenB, null);
    assert.deepEqual(
      (await status(a, sa)).map((row) => Object.keys(row).sort()),
      [["connection_id", "repository", "updated_at"]],
    );
    assert.equal(await use(a, sa, "alex/app", idA), tokenA);
    assert.equal(await use(b, sb, "other/app", idB), tokenB);
    assert.equal(await use(a, sb, "alex/app", idA), null);
    assert.equal(await use(b, sb, "alex/app", idA), null);
    assert.equal(await use(a, sa, "other/app", idA), null);
    await assert.rejects(() => save(a, sb, "alex/app", tokenA, idA), /Invalid GitHub connection/);
    await assert.rejects(
      () => save(guest, sg, "alex/app", tokenA, null),
      /Invalid GitHub connection/,
    );
    await assert.rejects(() => save(a, sa, "alex/..", tokenA, idA), /Invalid GitHub connection/);
    await assert.rejects(
      () => save(a, sa, "alex/app", "ghp_classic", idA),
      /Invalid GitHub connection/,
    );
    await assert.rejects(() => save(a, sa, "alex/app", tokenB, null), /connection changed/);
    const rotated = await save(a, sa, "alex/app", tokenB, idA);
    assert.notEqual(rotated, idA);
    assert.equal(await use(a, sa, "alex/app", idA), null);
    assert.equal(await use(a, sa, "alex/app", rotated), tokenB);
    await remove(a, sa, idA);
    assert.equal(await use(a, sa, "alex/app", rotated), tokenB);
    await exec("reset role");
    assert.deepEqual(await query("select count(*)::int n from vault.secrets"), [{ n: 2 }]);
    await query("delete from auth.sessions where id=$1", [sa]);
    await exec("set role service_role");
    await assert.rejects(() => status(a, sa), /Active Alo session required/);
    assert.equal(await use(a, sa, "alex/app", rotated), null);
    await assert.rejects(() => remove(a, sa, rotated), /Active Alo session required/);
    await remove(b, sb, idB);
    await exec("reset role");
    assert.deepEqual(await query("select count(*)::int n from vault.secrets"), [{ n: 1 }]);
    await query("delete from auth.users where id=$1", [a]);
    assert.deepEqual(await query("select count(*)::int n from vault.secrets"), [{ n: 0 }]);
  } finally {
    await db.close();
  }
});
