import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

export const DRAFT = "docs/security/alo-2027/draft.sql";
/** One repeats an existing table, the other needs two real accounts. Neither changes the schema. */
const NOT_HERE = ["20260808165102_", "20261101152100_"];

// The historical ALO-2027 schema is deliberately installed by its test after
// the pre-bootstrap snapshot. Its dependent migrations must follow that step,
// exactly as they do on the authorized standalone production database.
export const ALO_2027_POST_DRAFT = [
  "20261231031300_game_save_expected_owner.sql",
  "20261231050600_account_devices_expected_owner.sql",
  "20261231073800_nexus_timed_secret_drops.sql",
  "20261231083000_nexus_blind_vote.sql",
  "20261231093000_alo_connect_friend_round.sql",
  "20261231190521_alo_guest_social_guard.sql",
] as const;
export async function applyAlo2027PostDraft(db: PGlite) {
  for (const name of ALO_2027_POST_DRAFT) {
    await db.exec(readFileSync("supabase/migrations/" + name, "utf8"));
  }
}

/** A throwaway local database with base migrations; post-draft migrations run after bootstrap. */
export async function localAloDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create role supabase_auth_admin; create role supabase_storage_admin;
    create schema auth; create schema storage; create schema extensions; create schema vault;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('app.subject', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('app.claims', true), ''), '{}')::jsonb $$;
    create function auth.role() returns text language sql stable as $$ select current_user::text $$;
    create table auth.users(id uuid primary key default gen_random_uuid(), email text,
      raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}',
      is_anonymous boolean default false, email_confirmed_at timestamptz default now(),
      created_at timestamptz default now(), deleted_at timestamptz);
    create table auth.sessions(id uuid primary key default gen_random_uuid(),
      user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now(),
      updated_at timestamptz default now(), not_after timestamptz, user_agent text);
    create table storage.buckets(id text primary key, name text, public boolean default false,
      file_size_limit bigint, allowed_mime_types text[], owner uuid);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text,
      owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now());
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant execute on all functions in schema auth, storage to public;
    create publication supabase_realtime;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  const folder = "supabase/migrations/";
  for (const name of readdirSync(folder)
    .filter(
      (file) =>
        file.endsWith(".sql") &&
        !NOT_HERE.some((prefix) => file.startsWith(prefix)) &&
        !ALO_2027_POST_DRAFT.some((name) => file === name),
    )
    .sort()) {
    try {
      await db.exec(readFileSync(folder + name, "utf8"));
    } catch (error) {
      await db.close();
      throw new Error(`${name}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return db;
}
