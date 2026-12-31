import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captureDashboardAccountSnapshot,
  dashboardSnapshotScope,
  sameDashboardAccountSnapshot,
  validDashboardAccountSnapshot,
  dashboardFirstDeviceConflict,
  applyDashboardSnapshotWrites,
  planDashboardSnapshotWrites,
} from "../src/lib/dashboard-account-snapshot";
import { dashboardLayoutStorageKey } from "../src/lib/dashboard-layout";
const owner = "owner-A";
const registryKey = "registry:owner-A";
const storage = () => {
  const data = new Map<string, string>();
  return {
    setItem: (k: string, v: string) => data.set(k, v),
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => data.delete(k),
  };
};
const put = (
  s: ReturnType<typeof storage>,
  page: string,
  viewport: "shared" | "phone" | "wide",
  items: unknown,
  id = owner,
) =>
  s.setItem(
    dashboardLayoutStorageKey(dashboardSnapshotScope(id, page, viewport)),
    JSON.stringify(items),
  );
test("missing is not an explicit empty layout; foreign, unrelated and unregistered keys are excluded", () => {
  const s = storage();
  put(s, "default", "shared", [{ id: "news", size: "lg" }], "owner-B");
  put(s, "p:unregistered", "shared", [{ id: "news", size: "lg" }]);
  s.setItem("api-key", "never captured");
  assert.equal(captureDashboardAccountSnapshot(owner, registryKey, s), null);
  put(s, "default", "shared", []);
  assert.deepEqual(captureDashboardAccountSnapshot(owner, registryKey, s)?.arrangements, [
    { page: "default", viewport: "shared", items: [] },
  ]);
});
test("preserves page identity, archived layouts, registered Space shortcuts and device variants", () => {
  const s = storage();
  s.setItem(
    registryKey,
    JSON.stringify({
      selected: "default",
      deviceLayouts: true,
      pages: [{ id: "p:original-random", name: "School Space", archived: true }],
    }),
  );
  put(s, "p:original-random", "phone", [{ id: "timetable", size: "lg" }]);
  put(s, "p:space-gym", "wide", [{ id: "weeklyVolume", size: "md" }]);
  const snap = captureDashboardAccountSnapshot(owner, registryKey, s)!;
  assert.equal(snap.pages[0]?.id, "p:original-random");
  assert.equal(snap.pages[0]?.archived, true);
  assert.equal(snap.arrangements.length, 2);
  assert.equal(validDashboardAccountSnapshot(snap), true);
  assert.equal(
    sameDashboardAccountSnapshot(snap, {
      ...snap,
      arrangements: [...snap.arrangements].reverse(),
    }),
    true,
  );
});
test("rejects malformed or duplicate layouts, unexpected fields and foreign scopes", () => {
  const s = storage();
  put(s, "default", "shared", [{ id: "news", size: "md", apiKey: "no" }]);
  assert.throws(() => captureDashboardAccountSnapshot(owner, registryKey, s));
  put(s, "default", "shared", [
    { id: "news", size: "md" },
    { id: "news", size: "lg" },
  ]);
  assert.throws(() => captureDashboardAccountSnapshot(owner, registryKey, s));
  put(s, "default", "shared", [{ id: "news", size: "md" }]);
  const snap = captureDashboardAccountSnapshot(owner, registryKey, s)!;
  assert.equal(
    validDashboardAccountSnapshot({
      ...snap,
      arrangements: [...snap.arrangements, ...snap.arrangements],
    }),
    false,
  );
  assert.equal(
    validDashboardAccountSnapshot({
      ...snap,
      arrangements: [{ page: "owner-B:default", viewport: "shared", items: [] }],
    }),
    false,
  );
});
test("widget order matters even when all widget IDs remain identical", () => {
  const s = storage();
  put(s, "default", "shared", [
    { id: "news", size: "md" },
    { id: "games", size: "lg" },
  ]);
  const snap = captureDashboardAccountSnapshot(owner, registryKey, s)!;
  const other = {
    ...snap,
    arrangements: snap.arrangements.map((a) => ({
      ...a,
      items: [...a.items].reverse(),
    })),
  };
  assert.equal(sameDashboardAccountSnapshot(snap, other), false);
});
test("restore touches only reviewed owner scopes; missing and explicitly empty stay distinct", () => {
  const s = storage();
  put(s, "default", "phone", [{ id: "games", size: "lg" }]);
  put(s, "p:unlisted", "shared", [{ id: "news", size: "lg" }]);
  put(s, "default", "shared", [{ id: "news", size: "lg" }], "owner-B");
  const remote = {
    selected: "default",
    deviceLayouts: false,
    pages: [],
    arrangements: [{ page: "default", viewport: "shared" as const, items: [] }],
  };
  const writes = planDashboardSnapshotWrites(owner, registryKey, remote);
  assert.equal(writes.at(-1)?.key, registryKey);
  assert.equal(
    applyDashboardSnapshotWrites(s, writes, () => true),
    "saved",
  );
  assert.deepEqual(captureDashboardAccountSnapshot(owner, registryKey, s), remote);
  assert.notEqual(
    s.getItem(dashboardLayoutStorageKey(dashboardSnapshotScope(owner, "p:unlisted", "shared"))),
    null,
  );
  assert.notEqual(
    s.getItem(dashboardLayoutStorageKey(dashboardSnapshotScope("owner-B", "default", "shared"))),
    null,
  );
});
test("failed local restore rolls back the full changed prefix without touching other data", () => {
  const s = storage();
  put(s, "default", "shared", [{ id: "news", size: "lg" }]);
  const before = captureDashboardAccountSnapshot(owner, registryKey, s)!;
  const remote = {
    selected: "default",
    deviceLayouts: false,
    pages: [],
    arrangements: [{ page: "default", viewport: "shared" as const, items: [] }],
  };
  const writes = planDashboardSnapshotWrites(owner, registryKey, remote);
  const wrapped = {
    ...s,
    setItem: (key: string, value: string) => {
      if (key === registryKey) throw Error("storage full");
      s.setItem(key, value);
    },
  };
  assert.equal(
    applyDashboardSnapshotWrites(wrapped, writes, () => true),
    "failed",
  );
  assert.deepEqual(captureDashboardAccountSnapshot(owner, registryKey, s), before);
  assert.equal(
    applyDashboardSnapshotWrites(s, writes, () => false),
    "failed",
  );
  assert.deepEqual(captureDashboardAccountSnapshot(owner, registryKey, s), before);
});

test("first-device conflict preserves divergent existing layouts but fresh devices can restore", () => {
  const local = {
    selected: "default",
    deviceLayouts: false,
    pages: [],
    arrangements: [],
  };
  const remote = { ...local, deviceLayouts: true };
  assert.equal(dashboardFirstDeviceConflict(local, remote, null), true);
  assert.equal(dashboardFirstDeviceConflict(null, remote, null), false);
  assert.equal(dashboardFirstDeviceConflict(local, { ...local }, null), false);
  assert.equal(dashboardFirstDeviceConflict(local, remote, 2), false);
});
