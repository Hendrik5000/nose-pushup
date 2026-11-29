import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  isMissingRelationError,
  mergeMiraMemoryNotes,
  MIRA_MEMORY_TABLE,
  syncMiraMemoryNotes,
  type MiraMemoryRowInsert,
  type MiraMemorySupabase,
} from "../src/lib/mira-memory-sync.ts";
import type { MiraMemoryNote } from "../src/lib/mira-memory.ts";

const repoRoot = resolve(import.meta.dirname, "..");
const read = (relativePath: string) => readFileSync(resolve(repoRoot, relativePath), "utf8");

function note(
  id: string,
  text: string,
  createdAt: string,
  source: "manual" | "suggested" = "manual",
): MiraMemoryNote {
  return { id, text, createdAt, source };
}

type FakeOptions = {
  missing?: boolean;
  pullError?: { message?: string; code?: string };
  pushError?: { message?: string; code?: string };
};

function fakeClient(
  rows: MiraMemoryNote[],
  opts: FakeOptions = {},
): MiraMemorySupabase & { pushed: MiraMemoryRowInsert[]; tables: string[] } {
  const pushed: MiraMemoryRowInsert[] = [];
  const tables: string[] = [];
  return {
    pushed,
    tables,
    from(table: string) {
      tables.push(table);
      return {
        select(_columns: string) {
          return {
            eq(_column: string, _value: string) {
              if (opts.missing) {
                return Promise.resolve({
                  data: null,
                  error: { code: "42P01", message: "relation does not exist" },
                });
              }
              if (opts.pullError) {
                return Promise.resolve({ data: null, error: opts.pullError });
              }
              return Promise.resolve({
                data: rows.map((n) => ({
                  id: n.id,
                  text: n.text,
                  source: n.source,
                  created_at: n.createdAt,
                })),
                error: null,
              });
            },
          };
        },
        upsert(row) {
          pushed.push(...row);
          return Promise.resolve({ error: opts.pushError ?? null });
        },
        delete() {
          return {
            eq() {
              return Promise.resolve({ error: null });
            },
          };
        },
      };
    },
  };
}

test("merge dedupes by id and text, sorts newest first and caps at 40", () => {
  const local = [note("a", "Ich schreibe ein Buch", "2026-11-29T10:00:00Z")];
  const remote = [
    note("b", "ich schreibe  ein BUCH", "2026-11-29T09:00:00Z"),
    note("a", "Ich schreibe ein Buch", "2026-11-29T10:00:00Z"),
    note("c", "Ich trinke Kaffee", "2026-11-28T08:00:00Z"),
  ];
  const { notes, pulled } = mergeMiraMemoryNotes(local, remote);
  assert.deepEqual(
    notes.map((n) => n.id),
    ["b", "c"],
  );
  assert.equal(pulled, 2);

  const many = Array.from({ length: 60 }, (_, i) =>
    note("n" + i, "Notiz " + i, "2026-01-01T00:00:00Z"),
  );
  assert.equal(mergeMiraMemoryNotes([], many).notes.length, 40);
  assert.equal(mergeMiraMemoryNotes([], []).pulled, 0);
});

test("isMissingRelationError detects a missing cloud table", () => {
  assert.equal(isMissingRelationError({ code: "42P01" }), true);
  assert.equal(isMissingRelationError({ message: "Could not find the table" }), true);
  assert.equal(isMissingRelationError({ message: "network down" }), false);
  assert.equal(isMissingRelationError(null), false);
});

test("sync merges local and remote and pushes local-only notes", async () => {
  const local = [note("a", "Ich schreibe ein Buch", "2026-11-29T10:00:00Z")];
  const remote = [note("c", "Ich trinke Kaffee", "2026-11-28T08:00:00Z")];
  const client = fakeClient(remote);
  const saved: MiraMemoryNote[] = [];
  const result = await syncMiraMemoryNotes("user-1", client, {
    loadNotes: () => local,
    saveNotes: (notes) => {
      saved.push(...notes);
    },
    isEnabled: () => true,
  });
  assert.equal(result.status, "synced");
  assert.equal(result.pulled, 1);
  assert.equal(result.pushed, 1);
  assert.ok(client.tables.every((t) => t === MIRA_MEMORY_TABLE));
  assert.equal(client.pushed[0].id, "a");
  assert.equal(client.pushed[0].user_id, "user-1");
  assert.deepEqual(
    saved.map((n) => n.id),
    ["a", "c"],
  );
});

test("sync stays local-only when the cloud table is missing", async () => {
  const local = [note("a", "Ich schreibe ein Buch", "2026-11-29T10:00:00Z")];
  const client = fakeClient([], { missing: true });
  const result = await syncMiraMemoryNotes("user-1", client, {
    loadNotes: () => local,
    saveNotes: () => {},
    isEnabled: () => true,
  });
  assert.equal(result.status, "local-only");
  assert.match(result.reason, /Migration/);
  assert.deepEqual(
    result.notes.map((n) => n.id),
    ["a"],
  );
});

test("sync reports errors without touching local notes", async () => {
  const local = [note("a", "Ich schreibe ein Buch", "2026-11-29T10:00:00Z")];
  const pullFail = fakeClient([], { pullError: { message: "network down" } });
  const result = await syncMiraMemoryNotes("user-1", pullFail, {
    loadNotes: () => local,
    saveNotes: () => {},
    isEnabled: () => true,
  });
  assert.equal(result.status, "error");
  assert.deepEqual(
    result.notes.map((n) => n.id),
    ["a"],
  );

  const pushFail = fakeClient([], { pushError: { message: "insert failed" } });
  const result2 = await syncMiraMemoryNotes("user-1", pushFail, {
    loadNotes: () => local,
    saveNotes: () => {},
    isEnabled: () => true,
  });
  assert.equal(result2.status, "error");
});

test("guests and disabled memory never touch the cloud", async () => {
  const client = fakeClient([]);
  const guest = await syncMiraMemoryNotes(null, client, {
    loadNotes: () => [],
    saveNotes: () => {},
    isEnabled: () => true,
  });
  assert.equal(guest.status, "local-only");
  const disabled = await syncMiraMemoryNotes("user-1", client, {
    loadNotes: () => [],
    saveNotes: () => {},
    isEnabled: () => false,
  });
  assert.equal(disabled.status, "local-only");
  assert.equal(client.tables.length, 0);
});

test("migration enforces per-account RLS and the app wires the sync", () => {
  const migration = read("supabase/migrations/20261129120000_mira_memory_sync.sql");
  assert.match(migration, /create table if not exists public\.mira_memory_notes/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /auth\.uid\(\) = user_id/);
  assert.doesNotMatch(migration, /for update/);

  const route = read("src/routes/_authenticated/route.tsx");
  assert.match(route, /syncMiraMemoryNotes\(user\.id, asMiraMemorySupabase\(supabase\)\)/);
  assert.match(route, /if \(isGuest\) return/);

  const panel = read("src/components/MiraMemoryPanel.tsx");
  assert.match(panel, /pushMiraMemoryNote\(added, userId, asMiraMemorySupabase\(supabase\)\)/);
  assert.match(
    panel,
    /deleteMiraMemoryNoteRemote\(n\.id, userId, asMiraMemorySupabase\(supabase\)\)/,
  );
  assert.match(panel, /deleteAllMiraMemoryRemote\(userId, asMiraMemorySupabase\(supabase\)\)/);

  const memory = read("src/lib/mira-memory.ts");
  assert.match(memory, /export function saveMiraMemoryNotes/);
});
