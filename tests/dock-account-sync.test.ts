import test from "node:test";
import assert from "node:assert/strict";
import {
  dockLocalStorageKey,
  dockSnapshotToStorage,
  DOCK_ACCOUNT_LOCAL_CHANGE,
  captureDockAccountSnapshot,
  type DockAccountSnapshot,
} from "../src/lib/dock-account-snapshot";
import { ALO_DOCK_DEFAULTS } from "../src/lib/alo-dock";
import { migrateAloDockDefaults } from "../src/lib/alo-dock-folders";

test("corrupt local Dock is not automatically reset, overwritten or claimed as cloud data", () => {
  let writes = 0;
  const storage = {
    getItem: () => "{",
    setItem: () => {
      writes++;
    },
  };
  assert.equal(migrateAloDockDefaults(storage, new Set(ALO_DOCK_DEFAULTS)), null);
  assert.equal(writes, 0);
  assert.throws(() => captureDockAccountSnapshot("owner", storage));
});

test("Dock restoration ignores automatic defaults, respects edits and account revisions, preserves conflicts", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    startAccountPreferenceSync,
    getAccountPreferenceStatus,
    resolveDockAccountConflict,
    setDockEditingActive,
    hasDockLocalBackup,
  } = await import("../src/lib/account-preferences-sync");
  const values = new Map<string, string>();
  const windowTarget = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
    },
  });
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const [k, v] of Object.entries({
    window: windowTarget,
    document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
    navigator: { onLine: true },
  })) {
    originals.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, { configurable: true, value: v });
  }
  const owner = "member-a",
    second = "member-b",
    third = "member-c";
  const fresh: DockAccountSnapshot = {
    pins: [...ALO_DOCK_DEFAULTS],
    folders: [],
    profiles: { separate: false, phone: null, wide: null, named: [] },
  };
  const cloud: DockAccountSnapshot = {
    pins: ["folder:1", "mira"],
    folders: [{ id: "folder:1", label: "Spiele", apps: ["games", "darts"] }],
    profiles: {
      separate: true,
      phone: ["mira"],
      wide: ["folder:1"],
      named: [{ id: "p:gaming", name: "Gaming", pins: ["folder:1"] }],
    },
  };
  let remote: DockAccountSnapshot | null = cloud,
    revision = 3,
    rpcWrites = 0,
    stop = () => {};
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: remote ? [{ key: "dock-layout", value: remote, revision }] : [],
          error: null,
        }),
      }),
    }),
    rpc: async (
      _name: string,
      args: { p_key: string; p_value: unknown; p_expected_revision: number },
    ) => {
      assert.equal(args.p_key, "dock-layout");
      if (args.p_expected_revision !== revision) return { data: 0, error: null };
      remote = args.p_value as DockAccountSnapshot;
      rpcWrites++;
      return { data: ++revision, error: null };
    },
  });
  const wait = async (p: () => boolean) => {
    const end = Date.now() + 2500;
    while (!p() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    assert.equal(p(), true);
  };
  const read = (id: string) => captureDockAccountSnapshot(id, windowTarget.localStorage);
  function explicit(id: string, snapshot: DockAccountSnapshot) {
    values.set(dockLocalStorageKey(id), dockSnapshotToStorage(snapshot));
    windowTarget.dispatchEvent(
      new CustomEvent(DOCK_ACCOUNT_LOCAL_CHANGE, { detail: { owner: id } }),
    );
  }
  try {
    setAloOwner(owner);
    values.set(dockLocalStorageKey(owner), dockSnapshotToStorage(fresh));
    stop = startAccountPreferenceSync(owner, getClient);
    await wait(() => getAccountPreferenceStatus(owner, "dock-layout") === "synced");
    assert.deepEqual(read(owner), cloud);
    assert.equal(rpcWrites, 0);
    setDockEditingActive(owner, true);
    explicit(owner, { ...cloud, pins: [] });
    await new Promise((r) => setTimeout(r, 550));
    assert.equal(rpcWrites, 0);
    assert.equal(getAccountPreferenceStatus(owner, "dock-layout"), "pending");
    setDockEditingActive(owner, false);
    await wait(
      () => rpcWrites === 1 && getAccountPreferenceStatus(owner, "dock-layout") === "synced",
    );
    assert.deepEqual(remote, { ...cloud, pins: [] });
    stop();

    setAloOwner(second);
    const local = { ...fresh, pins: ["training"] };
    values.set(dockLocalStorageKey(second), dockSnapshotToStorage(local));
    stop = startAccountPreferenceSync(second, getClient);
    await wait(() => getAccountPreferenceStatus(second, "dock-layout") === "conflict");
    assert.deepEqual(read(second), local);
    assert.equal(resolveDockAccountConflict(second, false), true);
    await wait(() => getAccountPreferenceStatus(second, "dock-layout") === "synced");
    assert.deepEqual(read(second), remote);
    assert.equal(hasDockLocalBackup(second), true);
    assert.equal(hasDockLocalBackup(owner), false);
    assert.equal(rpcWrites, 1);
    stop();

    setAloOwner(third);
    remote = null;
    revision = 0;
    values.set(dockLocalStorageKey(third), dockSnapshotToStorage(fresh));
    stop = startAccountPreferenceSync(third, getClient);
    await new Promise((r) => setTimeout(r, 550));
    assert.equal(rpcWrites, 1);
    explicit(third, fresh); // an explicit user reset is a real choice, not a rollout default
    await wait(
      () => rpcWrites === 2 && getAccountPreferenceStatus(third, "dock-layout") === "synced",
    );
    assert.deepEqual(remote, fresh);
    assert.deepEqual(read(second), { ...cloud, pins: [] });
  } finally {
    stop();
    setAloOwner(null);
    if (priorEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = priorEnv;
    for (const [k, v] of originals) {
      if (v) Object.defineProperty(globalThis, k, v);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});
