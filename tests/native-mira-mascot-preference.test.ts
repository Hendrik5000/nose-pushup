import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  createMascotAccountPreference,
  readMascotDevicePreferences,
  type MascotClient,
} from "../expo/mira-mascot-preference";
import { createSpotlightAccountScope } from "../expo/spotlight-scope";

const ids = [
  "pixel",
  "orbit",
  "nova",
  "mochi",
  "koa",
  "pip",
  "flux",
  "axel",
  "terra",
  "luna",
  "drako",
];
const owner = "owner-a";
const key = "mira-mascot";
function fixture() {
  const scope = createSpotlightAccountScope();
  scope.update(owner);
  let user: { id: string; is_anonymous?: boolean } = { id: owner, is_anonymous: false };
  let row: { user_id: string; key: string; value: string; revision: number } | null = {
    user_id: owner,
    key,
    value: "nova",
    revision: 3,
  };
  let offline = false;
  let onQuery = () => {};
  let onSave = () => {};
  const reads: string[] = [];
  const writes: unknown[] = [];
  const client = {
    auth: {
      getUser: async () => ({ data: { user }, error: offline ? "offline" : null }),
    },
    from: (table: string) => {
      assert.equal(table, "alo_account_preferences");
      return {
        select: (columns: string) => {
          assert.equal(columns, "user_id,key,value,revision");
          return {
            eq: (field: string, value: string) => {
              assert.equal(field, "user_id");
              assert.equal(value, owner);
              return {
                eq: (field: string, value: string) => {
                  assert.equal(field, "key");
                  assert.equal(value, key);
                  return {
                    maybeSingle: async () => {
                      reads.push(value);
                      onQuery();
                      return { data: row ? { ...row } : null, error: null };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      assert.equal(name, "alo_save_account_preference");
      assert.equal(args.p_expected_user, owner);
      assert.equal(args.p_key, key);
      writes.push(args);
      const current = row?.revision ?? 0;
      if (current !== args.p_expected_revision) return { data: 0, error: null };
      row = { user_id: owner, key, value: String(args.p_value), revision: current + 1 };
      onSave();
      return { data: current + 1, error: null };
    },
  } as unknown as MascotClient;
  return {
    sync: createMascotAccountPreference(client, scope.capture(owner), ids),
    scope,
    reads,
    writes,
    setUser: (next: typeof user) => (user = next),
    setRow: (next: typeof row) => (row = next),
    setOffline: (next: boolean) => (offline = next),
    onQuery: (next: () => void) => (onQuery = next),
    onSave: (next: () => void) => (onSave = next),
  };
}

test("Native, Web and the current original preference allowlist agree", () => {
  for (const file of ["../expo/SoftPets.tsx", "../src/lib/mira-mascot.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    const table = source.slice(
      source.indexOf("export const MIRA_MASCOTS"),
      source.indexOf("] as const;"),
    );
    assert.deepEqual(
      [...table.matchAll(/id: "([^"]+)"/g)].map((match) => match[1]),
      ids,
    );
  }
  const sql = readFileSync(
    new URL(
      "../supabase/migrations/20261231093600_account_preferences_code_repository.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const mascots = sql.match(/when 'mira-mascot' then[^\n]+\n\s*\(([^)]*)\)/)?.[1];
  assert.deepEqual(
    [...mascots!.matchAll(/'([^']+)'/g)].map((match) => match[1]),
    ids,
  );
});

test("existing server choice loads without importing the device default", async () => {
  const f = fixture();
  assert.deepEqual(await f.sync.save("pixel"), { status: "unavailable" });
  assert.equal(f.writes.length, 0);
  assert.deepEqual(await f.sync.read(), { status: "ready", row: { value: "nova", revision: 3 } });
  assert.equal(f.writes.length, 0);
  assert.deepEqual(await f.sync.save("admin"), { status: "invalid" });
  assert.deepEqual(await f.sync.save("mochi"), { status: "saved" });
  assert.deepEqual(f.writes, [
    { p_expected_user: owner, p_key: key, p_value: "mochi", p_expected_revision: 3 },
  ]);
});

test("empty account creates its first row only after an explicit valid choice", async () => {
  const f = fixture();
  f.setRow(null);
  assert.deepEqual(await f.sync.read(), { status: "ready", row: null });
  assert.equal(f.writes.length, 0);
  assert.deepEqual(await f.sync.save("orbit"), { status: "saved" });
  assert.equal((f.writes[0] as Record<string, unknown>).p_expected_revision, 0);
});

test("guest, unverified identity and offline preserve local-only behavior", async () => {
  for (const user of [
    { id: owner, is_anonymous: true },
    { id: owner },
    { id: "owner-b", is_anonymous: false },
  ]) {
    const f = fixture();
    f.setUser(user);
    assert.deepEqual(await f.sync.read(), { status: user.id === owner ? "guest" : "stale" });
    assert.equal(f.reads.length, 0);
    assert.equal(f.writes.length, 0);
  }
  const f = fixture();
  f.setOffline(true);
  assert.deepEqual(await f.sync.read(), { status: "unavailable" });
  assert.deepEqual(await f.sync.save("pixel"), { status: "unavailable" });
  assert.equal(f.writes.length, 0);
});

test("stale epoch, identity or late query are rejected before writes", async () => {
  const f = fixture();
  await f.sync.read();
  f.scope.update("owner-b");
  f.scope.update(owner);
  assert.deepEqual(await f.sync.save("pixel"), { status: "stale" });
  assert.equal(f.writes.length, 0);
  const g = fixture();
  g.onQuery(() => g.scope.update(null));
  assert.deepEqual(await g.sync.read(), { status: "stale" });
  assert.equal(g.writes.length, 0);
  const h = fixture();
  await h.sync.read();
  h.setUser({ id: owner, is_anonymous: true });
  assert.deepEqual(await h.sync.save("pixel"), { status: "guest" });
  assert.equal(h.writes.length, 0);
});

test("CAS conflict never overwrites newer choice or automatically rebases", async () => {
  const f = fixture();
  await f.sync.read();
  f.setRow({ user_id: owner, key, value: "drako", revision: 4 });
  assert.deepEqual(await f.sync.save("pixel"), { status: "conflict" });
  assert.deepEqual(await f.sync.save("pixel"), { status: "unavailable" });
  assert.equal(f.writes.length, 1);
  assert.deepEqual(await f.sync.read(), { status: "ready", row: { value: "drako", revision: 4 } });
  assert.deepEqual(await f.sync.save("pixel"), { status: "saved" });
});

test("unconfirmed readback and logout in flight never report a successful save", async () => {
  const f = fixture();
  await f.sync.read();
  f.onSave(() => f.setOffline(true));
  assert.deepEqual(await f.sync.save("pixel"), { status: "unconfirmed" });
  assert.equal(f.writes.length, 1);
  const g = fixture();
  await g.sync.read();
  g.onSave(() => g.scope.update(null));
  assert.deepEqual(await g.sync.save("pixel"), { status: "stale" });
  const h = fixture();
  h.setRow({ user_id: "owner-b", key, value: "nova", revision: 1 });
  assert.deepEqual(await h.sync.read(), { status: "unavailable" });
});

test("overlapping saves cannot send a second CAS against a stale revision", async () => {
  const f = fixture();
  await f.sync.read();
  const first = f.sync.save("pixel");
  assert.deepEqual(await f.sync.save("nova"), { status: "busy" });
  assert.deepEqual(await first, { status: "saved" });
  assert.equal(f.writes.length, 1);
});

test("failed device read retries the identical owner key without writing or uploading", async () => {
  const scope = createSpotlightAccountScope();
  scope.update(owner);
  const lease = scope.capture(owner);
  let attempts = 0;
  const raw = JSON.stringify({ mascot: "luna", scene: false, read: true });
  const store = {
    getItemAsync: async (name: string) => {
      assert.equal(name, "alo.preferences." + owner);
      if (++attempts === 1) throw Error("temporarily locked");
      return raw;
    },
  };
  assert.deepEqual(await readMascotDevicePreferences(store, lease, owner, ids), {
    status: "unavailable",
  });
  assert.deepEqual(await readMascotDevicePreferences(store, lease, owner, ids), {
    status: "ready",
    options: { mascot: "luna", scene: false, read: true },
  });
  assert.equal(attempts, 2);
});

test("corrupt device record and old owner never become an empty default record", async () => {
  const scope = createSpotlightAccountScope();
  scope.update(owner);
  const lease = scope.capture(owner);
  let calls = 0;
  const storage = {
    getItemAsync: async () => {
      calls++;
      return "invalid JSON";
    },
  };
  assert.deepEqual(await readMascotDevicePreferences(storage, lease, owner, ids), {
    status: "unavailable",
  });
  assert.deepEqual(await readMascotDevicePreferences(storage, lease, "owner-b", ids), {
    status: "stale",
  });
  assert.equal(calls, 1);
  const late = {
    getItemAsync: async () => {
      scope.update("owner-b");
      scope.update(owner);
      return JSON.stringify({ mascot: "drako", scene: true, read: false });
    },
  };
  assert.deepEqual(await readMascotDevicePreferences(late, lease, owner, ids), {
    status: "stale",
  });
});
