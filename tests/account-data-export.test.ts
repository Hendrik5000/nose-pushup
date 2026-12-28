/**
 * Alo 1.233: Datenhoheit — Konto-Datenexport (Phase 5, nicht-DB-Anteil).
 * Die Lib liest nur eigene Zeilen (RLS-autoritativ); hier mit Stub-Client.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  ACCOUNT_EXPORT_TABLES,
  accountExportOwners,
  accountDataFileName,
  collectAccountData,
  type AccountExportClient,
} from "../src/lib/account-data-export.ts";

type FakeTable = { data: unknown[]; error: { message: string } | null };

function respond<T>(res: { data: T; error: { message: string } | null }) {
  const page = (from: number, to: number) =>
    Promise.resolve({
      data: Array.isArray(res.data) ? res.data.slice(from, to + 1) : res.data,
      error: res.error,
    });
  return { maybeSingle: () => Promise.resolve(res), order: () => ({ range: page }) };
}

function fakeClient(
  tables: Record<string, FakeTable>,
  profile: { data: unknown; error: { message: string } | null },
): AccountExportClient {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: (column: string) => {
          if (table === "profiles" && column === "id") return respond(profile);
          const entry = tables[table];
          return respond(entry ?? { data: [], error: null });
        },
      }),
    }),
  } as unknown as AccountExportClient;
}

test("Alo 1.233: Konto-Export sammelt alle konto-eigenen Tabellen", async () => {
  const client = fakeClient(
    {
      workouts: { data: [{ id: "w1" }, { id: "w2" }], error: null },
      health_entries: { data: [{ id: "h1" }], error: null },
    },
    { data: { id: "u1", display_name: "Hendrik" }, error: null },
  );
  const result = await collectAccountData(client, "u1", new Date("2026-12-01T10:00:00Z"));
  assert.equal(result.kind, "alo-account-data-export");
  assert.equal(result.accountId, "u1");
  assert.equal(result.collectedAt, "2026-12-01T10:00:00.000Z");
  assert.deepEqual(result.errors, []);
  assert.equal(result.tables.length, ACCOUNT_EXPORT_TABLES.length);
  const workouts = result.tables.find((entry) => entry.table === "workouts");
  assert.ok(workouts);
  assert.equal(workouts.count, 2);
  assert.deepEqual(workouts.rows, [{ id: "w1" }, { id: "w2" }]);
  assert.deepEqual(result.profile, { id: "u1", display_name: "Hendrik" });
});

test("Alo 1.233: Fehler einzelner Tabellen werden ehrlich gemeldet, Rest exportiert", async () => {
  const client = fakeClient(
    {
      workouts: { data: [], error: { message: "permission denied" } },
      daily_stats: { data: [{ day: "2026-12-01" }], error: null },
    },
    { data: null, error: null },
  );
  const result = await collectAccountData(client, "u1");
  assert.deepEqual(result.errors, ["workouts: permission denied"]);
  const failed = result.tables.find((entry) => entry.table === "workouts");
  assert.equal(failed, undefined);
  const stats = result.tables.find((entry) => entry.table === "daily_stats");
  assert.ok(stats);
  assert.equal(stats.count, 1);
});

test("Alo 1.233: Profil-Lesefehler landen im errors-Feld", async () => {
  const client = fakeClient({}, { data: null, error: { message: "profile read failed" } });
  const result = await collectAccountData(client, "u1");
  assert.deepEqual(result.errors, ["profiles: profile read failed"]);
  assert.equal(result.profile, null);
});

test("Alo 1.233: Export-Dateiname enthält das Datum", () => {
  assert.equal(
    accountDataFileName(new Date("2026-12-01T10:00:00Z")),
    "alo-konto-export-2026-12-01.json",
  );
});

test("ALO-196: mehr als 1.000 Einträge kommen vollständig in den Export", async () => {
  const workouts = Array.from({ length: 2_345 }, (_, id) => ({ id }));
  const client = fakeClient(
    { workouts: { data: workouts, error: null } },
    { data: {}, error: null },
  );
  const result = await collectAccountData(client, "u1");
  assert.deepEqual(result.tables.find((entry) => entry.table === "workouts")?.rows, workouts);
});

test("ALO-196: jeder Bereich hat id und Besitzerspalte, Geräteschlüssel bleiben draußen", () => {
  const types = readFileSync("src/integrations/supabase/types.ts", "utf8");
  for (const table of ACCOUNT_EXPORT_TABLES) {
    const row = types.split(`\n      ${table}: {\n        Row: {`)[1]?.split("}")[0];
    assert.ok(row, table);
    for (const column of ["id", ...accountExportOwners(table)])
      assert.match(row, new RegExp(`^ {10}${column}: `, "m"), `${table}.${column}`);
  }
  assert.ok(!(ACCOUNT_EXPORT_TABLES as string[]).includes("push_subscriptions"));
});
