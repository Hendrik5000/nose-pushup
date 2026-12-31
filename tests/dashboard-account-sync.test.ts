import { test } from "node:test";
import assert from "node:assert/strict";
import { saveLayout, dashboardLayoutStorageKey } from "../src/lib/dashboard-layout";
import { dashboardSnapshotScope } from "../src/lib/dashboard-account-snapshot";
import type { DashboardAccountSnapshot } from "../src/lib/dashboard-account-snapshot";

test("dashboard account hydration, edits, conflict and drag lock use confirmed revisions", async () => {
  const priorEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const { setAloOwner } = await import("../src/lib/alo-store");
  const {
    getAccountPreferenceStatus,
    startAccountPreferenceSync,
    resolveDashboardAccountConflict,
    setDashboardDragActive,
    hasDashboardLocalBackup,
  } = await import("../src/lib/account-preferences-sync");
  const { scopedStorageKey } = await import("../src/integrations/supabase/backendScope");
  const data = new Map<string, string>();
  const windowTarget = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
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
    second = "member-b";
  const snapshot = (size: "sm" | "md" | "lg"): DashboardAccountSnapshot => ({
    selected: "default",
    deviceLayouts: false,
    pages: [],
    arrangements: [{ page: "default", viewport: "shared", items: [{ id: "news", size }] }],
  });
  let remote = snapshot("lg"),
    revision = 3,
    rpcWrites = 0,
    stop = () => {};
  const getClient = async () => ({
    from: () => ({
      select: () => ({
        eq: async (_column: string, user: string) => ({
          data: [{ key: "dashboard-layout", value: remote, revision }],
          error: null,
        }),
      }),
    }),
    rpc: async (
      _name: string,
      args: {
        p_expected_user: string;
        p_key: string;
        p_value: unknown;
        p_expected_revision: number;
      },
    ) => {
      assert.equal(args.p_key, "dashboard-layout");
      if (args.p_expected_revision !== revision) return { data: 0, error: null };
      remote = args.p_value as DashboardAccountSnapshot;
      rpcWrites++;
      return { data: ++revision, error: null };
    },
  });
  const wait = async (predicate: () => boolean) => {
    const end = Date.now() + 2000;
    while (!predicate() && Date.now() < end)
      await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(predicate(), true);
  };
  const key = (id: string) =>
    dashboardLayoutStorageKey(dashboardSnapshotScope(id, "default", "shared"));
  try {
    setAloOwner(owner);
    stop = startAccountPreferenceSync(owner, getClient);
    await wait(() => getAccountPreferenceStatus(owner, "dashboard-layout") === "synced");
    assert.deepEqual(JSON.parse(data.get(key(owner))!), snapshot("lg").arrangements[0]!.items);
    assert.equal(rpcWrites, 0);
    saveLayout([{ id: "news", size: "sm" }], dashboardSnapshotScope(owner, "default", "shared"));
    await wait(
      () => rpcWrites === 1 && getAccountPreferenceStatus(owner, "dashboard-layout") === "synced",
    );
    assert.equal(remote.arrangements[0]!.items[0]!.size, "sm");
    setDashboardDragActive(owner, dashboardSnapshotScope(owner, "default", "shared"), true);
    remote = snapshot("md");
    revision++;
    windowTarget.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 550));
    assert.equal(JSON.parse(data.get(key(owner))!)[0].size, "sm");
    setDashboardDragActive(owner, dashboardSnapshotScope(owner, "default", "shared"), false);
    await wait(() => JSON.parse(data.get(key(owner))!)[0].size === "md");
    stop();

    setAloOwner(second);
    data.set(
      scopedStorageKey("alo-home-widget-pages", second),
      JSON.stringify({ selected: "default", pages: [] }),
    );
    data.set(key(second), JSON.stringify([{ id: "news", size: "lg" }]));
    stop = startAccountPreferenceSync(second, getClient);
    await wait(() => getAccountPreferenceStatus(second, "dashboard-layout") === "conflict");
    assert.equal(JSON.parse(data.get(key(second))!)[0].size, "lg");
    assert.equal(resolveDashboardAccountConflict(second, false), true);
    await wait(() => getAccountPreferenceStatus(second, "dashboard-layout") === "synced");
    assert.equal(JSON.parse(data.get(key(second))!)[0].size, "md");
    assert.equal(hasDashboardLocalBackup(second), true);
    assert.equal(hasDashboardLocalBackup(owner), false);
    assert.equal(rpcWrites, 1);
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
