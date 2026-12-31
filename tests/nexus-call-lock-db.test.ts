import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migration = readFileSync("supabase/migrations/20261231144500_nexus_calls_lock.sql", "utf8");

test("database lock stops every call RPC and rejects stale active writes without deleting history", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE TABLE public.calls(id int primary key, status text, ended_at timestamptz);
      CREATE TABLE public.call_signals(id int primary key, call_id int);
      CREATE FUNCTION public.start_call(uuid, text, uuid) RETURNS jsonb LANGUAGE sql AS 'SELECT null::jsonb';
      CREATE FUNCTION public.respond_to_call(uuid, boolean) RETURNS text LANGUAGE sql AS 'SELECT null::text';
      CREATE FUNCTION public.end_call(uuid, boolean) RETURNS text LANGUAGE sql AS 'SELECT null::text';
      CREATE FUNCTION public.send_call_signal(uuid, text, jsonb) RETURNS boolean LANGUAGE sql AS 'SELECT false';
      CREATE FUNCTION public.get_my_incoming_calls() RETURNS text LANGUAGE sql AS 'SELECT null::text';
      GRANT SELECT ON public.calls, public.call_signals TO authenticated;
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role, authenticated, anon;
      INSERT INTO public.calls VALUES
        (1, 'ringing', NULL), (2, 'accepted', NULL),
        (3, 'ended', '2026-01-01'), (4, 'missed', '2026-01-02');
    `);
    await db.exec(migration);
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const signature of [
        "start_call(uuid,text,uuid)",
        "respond_to_call(uuid,boolean)",
        "end_call(uuid,boolean)",
        "send_call_signal(uuid,text,jsonb)",
        "get_my_incoming_calls()",
      ]) {
        const { rows } = await db.query<{ allowed: boolean }>(
          "SELECT has_function_privilege($1, $2, 'EXECUTE') AS allowed",
          [role, `public.${signature}`],
        );
        assert.equal(rows[0]?.allowed, false, `${role} ${signature}`);
      }
    }
    const { rows: history } = await db.query<{ id: number; status: string; closed: boolean }>(
      "SELECT id, status, ended_at IS NOT NULL AS closed FROM public.calls ORDER BY id",
    );
    assert.deepEqual(history, [
      { id: 1, status: "ended", closed: true },
      { id: 2, status: "ended", closed: true },
      { id: 3, status: "ended", closed: true },
      { id: 4, status: "missed", closed: true },
    ]);
    const { rows: read } = await db.query<{ readable: boolean }>(
      "SELECT has_table_privilege('authenticated', 'public.calls', 'SELECT') AS readable",
    );
    assert.equal(read[0]?.readable, true);
    // Even an owner-authorised, already running RPC cannot revive or create an active call.
    await assert.rejects(
      db.exec("INSERT INTO public.calls VALUES (5, 'ringing', NULL)"),
      /nexus_calls_disabled/,
    );
    await assert.rejects(
      db.exec("UPDATE public.calls SET status='accepted' WHERE id=1"),
      /nexus_calls_disabled/,
    );
    await assert.rejects(
      db.exec("INSERT INTO public.call_signals VALUES (1, 1)"),
      /nexus_calls_disabled/,
    );
  } finally {
    await db.close();
  }
});
