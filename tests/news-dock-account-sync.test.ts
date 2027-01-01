import assert from "node:assert/strict";
import test from "node:test";
import {
  createNewsDockAccountSync,
  NEWS_DOCK_KEY,
  type NewsDockClient,
  type NewsDockDependencies,
  type NewsDockScope,
} from "../src/lib/news-dock-account-sync";
import {
  validDockAccountSnapshot,
  validLocalNewsDockSnapshot,
  type DockAccountSnapshot,
} from "../src/lib/dock-account-snapshot";

const owner = "member-a";
const legacy: DockAccountSnapshot = {
  pins: ["mira", "nexus"],
  folders: [],
  profiles: { separate: false, phone: null, wide: null, named: [] },
};
const local: DockAccountSnapshot = {
  pins: ["news", "folder:reading"],
  folders: [{ id: "folder:reading", label: "Lesen", apps: ["news", "browser"] }],
  profiles: {
    separate: true,
    phone: ["news"],
    wide: ["folder:reading"],
    named: [{ id: "p:reading", name: "Lesen", pins: ["news"] }],
  },
};
type CloudRow = { user_id: string; key: string; value: unknown; revision: number };
function fixture() {
  let scope: NewsDockScope = { owner, epoch: 1, backend: "supabase:independent-test" };
  let authUser: { id: string; is_anonymous?: boolean } = { id: owner, is_anonymous: false };
  let migration = true;
  let readError = false;
  let corruptRead = false;
  let onProbe = () => {};
  let onRead = () => {};
  let onSave = () => {};
  const legacyRow: CloudRow = {
    user_id: owner,
    key: "dock-layout",
    value: structuredClone(legacy),
    revision: 7,
  };
  const rows: CloudRow[] = [legacyRow];
  const calls: string[] = [];
  const writes: unknown[] = [];
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { ...authUser } }, error: null }),
    },
    from: (table: string) => {
      assert.equal(table, "alo_account_preferences");
      return {
        select: (columns: string) => {
          assert.equal(columns, "user_id,key,value,revision");
          return {
            eq: (column: string, value: string) => {
              assert.equal(column, "user_id");
              assert.equal(value, owner);
              return {
                in: async (key: string, items: string[]) => {
                  assert.equal(key, "key");
                  assert.deepEqual(items, ["dock-layout", NEWS_DOCK_KEY]);
                  calls.push("read");
                  onRead();
                  return {
                    data: corruptRead
                      ? [...structuredClone(rows), { ...legacyRow, user_id: "member-b" }]
                      : structuredClone(rows),
                    error: readError ? "offline" : null,
                  };
                },
              };
            },
          };
        },
      };
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push(name);
      if (name === "alo_valid_news_dock_snapshot") {
        assert.ok(validLocalNewsDockSnapshot(args.snapshot));
        assert.equal(validDockAccountSnapshot(args.snapshot), false);
        onProbe();
        return { data: migration ? true : null, error: migration ? null : "PGRST202" };
      }
      assert.equal(name, "alo_save_account_preference");
      assert.equal(args.p_expected_user, owner);
      assert.equal(args.p_key, NEWS_DOCK_KEY);
      assert.ok(validLocalNewsDockSnapshot(args.p_value));
      writes.push(structuredClone(args));
      const row = rows.find((item) => item.key === NEWS_DOCK_KEY);
      const base = row?.revision ?? 0;
      if (args.p_expected_revision !== base) return { data: 0, error: null };
      const next = {
        user_id: owner,
        key: NEWS_DOCK_KEY,
        value: structuredClone(args.p_value),
        revision: base + 1,
      };
      if (row) rows[rows.indexOf(row)] = next;
      else rows.push(next);
      onSave();
      return { data: base + 1, error: null };
    },
  } as unknown as NewsDockClient;
  const deps: NewsDockDependencies = {
    current: () => ({ ...scope }),
    client: async () => {
      calls.push("client");
      return client;
    },
  };
  return {
    deps,
    calls,
    writes,
    rows,
    legacyRow,
    sync: () => createNewsDockAccountSync(owner, true, deps),
    setScope: (value: Partial<NewsDockScope>) => (scope = { ...scope, ...value }),
    setAuth: (value: typeof authUser) => (authUser = value),
    setMigration: (value: boolean) => (migration = value),
    setReadError: (value: boolean) => (readError = value),
    setCorruptRead: (value: boolean) => (corruptRead = value),
    setOnProbe: (value: () => void) => (onProbe = value),
    setOnRead: (value: () => void) => (onRead = value),
    setOnSave: (value: () => void) => (onSave = value),
    deviceWrite: (value: DockAccountSnapshot, revision: number) => {
      const row = rows.find((item) => item.key === NEWS_DOCK_KEY);
      const next = { user_id: owner, key: NEWS_DOCK_KEY, value: structuredClone(value), revision };
      if (row) rows[rows.indexOf(row)] = next;
      else rows.push(next);
    },
  };
}
async function preview(sync: ReturnType<typeof createNewsDockAccountSync>) {
  const result = await sync.read();
  assert.equal(result.status, "ready");
  if (result.status !== "ready") throw Error("not ready");
  return result.preview;
}

test("V2 is default disabled and absent migration is not an empty layout", async () => {
  const f = fixture();
  const disabled = createNewsDockAccountSync(owner, undefined, f.deps);
  assert.deepEqual(await disabled.read(), { status: "disabled" });
  assert.deepEqual(f.calls, []);
  f.setScope({ backend: null });
  assert.deepEqual(await f.sync().read(), { status: "unauthorized" });
  assert.deepEqual(f.calls, []);
  f.setScope({ backend: "supabase:independent-test" });
  f.setMigration(false);
  assert.deepEqual(await f.sync().read(), { status: "unavailable" });
  assert.equal(f.calls.includes("read"), false);
  assert.equal(f.writes.length, 0);
});

test("explicit adoption writes only the V2 CAS key; local and legacy retained", async () => {
  const f = fixture();
  const s = f.sync();
  const p = await preview(s);
  assert.deepEqual(p.legacy, { value: legacy, revision: 7 });
  assert.equal(p.news, null);
  assert.equal(f.writes.length, 0);
  assert.deepEqual(await s.save(p, local), { status: "conflict" });
  assert.deepEqual(await s.adopt(p, { ...local, pins: ["admin"] }), { status: "invalid" });
  const chosen = structuredClone(local);
  assert.deepEqual(await s.adopt(p, chosen), { status: "saved", revision: 1 });
  assert.deepEqual(chosen, local);
  assert.deepEqual(f.rows[0], f.legacyRow);
  assert.deepEqual(f.rows[0].value, legacy);
  assert.deepEqual(f.writes, [
    {
      p_expected_user: owner,
      p_key: NEWS_DOCK_KEY,
      p_value: local,
      p_expected_revision: 0,
    },
  ]);
  assert.deepEqual(await s.adopt(p, chosen), { status: "conflict" });
});

test("legacy and V2 revisions remain independent without silent rebase", async () => {
  const f = fixture();
  f.deviceWrite(local, 2);
  const s = f.sync();
  const p = await preview(s);
  assert.deepEqual(p.news, { value: local, revision: 2 });
  assert.deepEqual(await s.adopt(p, legacy), { status: "conflict" });
  f.deviceWrite({ ...local, pins: ["news"] }, 3);
  assert.deepEqual(await s.save(p, legacy), { status: "conflict" });
  assert.equal(f.writes.length, 1);
  assert.equal(f.rows[1].revision, 3);
  assert.deepEqual(await s.save(p, legacy), { status: "conflict" });
  const fresh = await preview(s);
  assert.deepEqual(await s.save(fresh, legacy), { status: "saved", revision: 4 });
  assert.deepEqual(f.rows[0].value, legacy);
  assert.equal(f.rows[0].revision, 7);
});

test("owner, epoch or backend switch invalidates old previews and async results", async () => {
  for (const change of [{ owner: "member-b" }, { epoch: 2 }, { backend: "supabase:other" }]) {
    const f = fixture();
    const s = f.sync();
    const p = await preview(s);
    f.setScope(change);
    assert.deepEqual(await s.adopt(p, local), { status: "stale" });
    assert.equal(f.writes.length, 0);
  }
  for (const during of ["probe", "read"] as const) {
    const f = fixture();
    const s = f.sync();
    if (during === "probe") f.setOnProbe(() => f.setScope({ epoch: 2 }));
    else f.setOnRead(() => f.setScope({ backend: "supabase:other" }));
    assert.deepEqual(await s.read(), { status: "stale" });
    assert.equal(f.writes.length, 0);
  }
  const f = fixture();
  const s = f.sync();
  const p = await preview(s);
  f.setOnSave(() => f.setScope({ epoch: 3 }));
  assert.deepEqual(await s.adopt(p, local), { status: "stale" });
  assert.equal(f.writes.length, 1);
});

test("foreign, guest, and unconfirmed authentication cannot probe, read or write", async () => {
  for (const identity of [
    { id: "member-b", is_anonymous: false },
    { id: owner, is_anonymous: true },
    { id: owner },
  ]) {
    const f = fixture();
    f.setAuth(identity);
    assert.deepEqual(await f.sync().read(), { status: "unauthorized" });
    assert.deepEqual(f.calls, ["client"]);
  }
  const f = fixture();
  const s = f.sync();
  const p = await preview(s);
  f.setAuth({ id: owner, is_anonymous: true });
  assert.deepEqual(await s.adopt(p, local), { status: "unauthorized" });
  assert.equal(f.writes.length, 0);
  const switched = fixture();
  switched.setOnRead(() => switched.setAuth({ id: "member-b", is_anonymous: false }));
  assert.deepEqual(await switched.sync().read(), { status: "unauthorized" });
});

test("foreign or duplicate rows and unavailable reads are not empty accounts", async () => {
  const f = fixture();
  f.setCorruptRead(true);
  assert.deepEqual(await f.sync().read(), { status: "unavailable" });
  f.setCorruptRead(false);
  f.deviceWrite(local, 1);
  f.rows.push(structuredClone(f.rows[1]));
  assert.deepEqual(await f.sync().read(), { status: "unavailable" });
  f.rows.pop();
  f.setReadError(true);
  assert.deepEqual(await f.sync().read(), { status: "unavailable" });
  assert.equal(f.writes.length, 0);
});

test("capability must still exist and unconfirmed readback is never saved", async () => {
  const f = fixture();
  const s = f.sync();
  const p = await preview(s);
  f.setMigration(false);
  assert.deepEqual(await s.adopt(p, local), { status: "unavailable" });
  assert.equal(f.writes.length, 0);
  f.setMigration(true);
  const fresh = await preview(s);
  f.setOnSave(() => f.setReadError(true));
  assert.deepEqual(await s.adopt(fresh, local), { status: "unconfirmed" });
  assert.equal(f.writes.length, 1);
  assert.deepEqual(await s.adopt(fresh, local), { status: "conflict" });
});

test("restoring V2 is explicit, reads again, and never writes cloud or legacy", async () => {
  const f = fixture();
  f.deviceWrite(local, 2);
  const s = f.sync();
  const p = await preview(s);
  const applied: DockAccountSnapshot[] = [];
  const apply = (value: DockAccountSnapshot) => {
    applied.push(value);
    return true;
  };
  assert.deepEqual(applied, []);
  assert.deepEqual(await s.restore(p, apply), { status: "restored" });
  assert.deepEqual(applied, [local]);
  assert.equal(f.writes.length, 0);
  assert.deepEqual(f.rows[0].value, legacy);
  assert.equal(f.calls.filter((call) => call === "read").length, 2);
  assert.deepEqual(await s.restore(p, apply), { status: "conflict" });
  const fresh = await preview(s);
  assert.deepEqual(await s.restore(fresh, () => false), { status: "unconfirmed" });
});

test("restore rejects stale revisions, changed owners, guest and missing migration", async () => {
  for (const change of ["revision", "owner", "guest", "migration"] as const) {
    const f = fixture();
    f.deviceWrite(local, 1);
    const s = f.sync();
    const p = await preview(s);
    if (change === "revision") f.deviceWrite(legacy, 2);
    else if (change === "owner") f.setOnRead(() => f.setScope({ owner: "member-b" }));
    else if (change === "guest") f.setAuth({ id: owner, is_anonymous: true });
    else f.setMigration(false);
    assert.deepEqual(
      await s.restore(p, () => {
        throw Error("must not apply");
      }),
      {
        status:
          change === "revision"
            ? "conflict"
            : change === "owner"
              ? "stale"
              : change === "guest"
                ? "unauthorized"
                : "unavailable",
      },
    );
    assert.equal(f.writes.length, 0);
  }
  const f = fixture();
  f.deviceWrite(local, 1);
  const disabled = createNewsDockAccountSync(owner, false, f.deps);
  assert.deepEqual(
    await disabled.restore({ legacy: null, news: { value: local, revision: 1 } }, () => {
      throw Error("must not apply");
    }),
    { status: "disabled" },
  );
  assert.deepEqual(f.calls, []);
});
