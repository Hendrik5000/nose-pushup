import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getAloOwner,
  getAloOwnerEpoch,
  setAloOwner,
  writeRecords,
  type AloRecord,
} from "../src/lib/alo-store";
import {
  readDashboardTaskViews,
  saveDashboardTaskChanges,
} from "../src/lib/dashboard-workspace-tasks";
import { completeIslandTask, readIslandDay, readSoon } from "../src/lib/island-day";
import { isIslandAlways, setIslandAlways } from "../src/lib/island-events";
import { scopedStorageKey } from "../src/integrations/supabase/backendScope";
import { tasksStorageKey } from "../src/lib/tasks";
import { calendarDate } from "../src/lib/alo-calendar";

function withWindow(run: (storage: Storage) => void) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const owner = getAloOwner();
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), { localStorage: storage }),
  });
  try {
    run(storage);
  } finally {
    setAloOwner(owner);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

test("Island always-on is owner and backend scoped, never adopts a legacy opt-in", () => {
  withWindow((storage) => {
    storage.setItem("alo-local:island-always", "true");
    setAloOwner("member-a");
    const a = getAloOwnerEpoch();
    assert.equal(isIslandAlways("member-a", a), false);
    assert.equal(setIslandAlways("member-a", a, true), true);
    assert.equal(storage.getItem(scopedStorageKey("alo-island-always", "member-a")), "true");
    assert.equal(isIslandAlways("member-a", a), true);
    setAloOwner("member-b");
    const b = getAloOwnerEpoch();
    assert.equal(isIslandAlways("member-b", b), false);
    assert.equal(isIslandAlways("member-a", a), false);
    assert.equal(setIslandAlways("member-a", a, false), false);
    assert.equal(setIslandAlways("member-b", b, false), true);
    setAloOwner("member-a");
    assert.equal(isIslandAlways("member-a", a), false);
    assert.equal(isIslandAlways("member-a", getAloOwnerEpoch()), true);
    assert.equal(setIslandAlways("member-a", a, false), false);
  });
});

test("Island task undo is bound to the exact completion and owner epoch", () => {
  withWindow((storage) => {
    const owner = "member-a";
    setAloOwner(owner);
    const epoch = getAloOwnerEpoch();
    storage.setItem(
      tasksStorageKey(owner),
      JSON.stringify([
        { id: "task-1", title: "Test", done: false, createdAt: "", due: calendarDate() },
      ]),
    );
    const item = readIslandDay(owner).rows.find((row) => row.kind === "task")!;
    assert.ok(item.taskStamp);
    const undo = completeIslandTask(item, owner, epoch);
    const get = () => readDashboardTaskViews(owner)[0];
    assert.equal(get().done, true);
    undo();
    assert.equal(get().done, false);
    const next = readIslandDay(owner).rows.find((row) => row.kind === "task")!;
    const obsolete = completeIslandTask(next, owner, epoch);
    const first = get();
    saveDashboardTaskChanges(owner, epoch, [first], [{ ...first, done: false, doneAt: undefined }]);
    const opened = get();
    const later = new Date(Date.parse(first.doneAt!) + 2000).toISOString();
    saveDashboardTaskChanges(owner, epoch, [opened], [{ ...opened, done: true, doneAt: later }]);
    assert.throws(obsolete, /geändert|Konflikt/);
    assert.equal(get().doneAt, later);
    assert.equal(get().done, true);
    setAloOwner("member-b");
    assert.throws(obsolete, /Konto gewechselt/);
    setAloOwner(owner);
    assert.throws(obsolete, /Konto gewechselt/);
    assert.equal(get().doneAt, later);
  });
});

test("Island upcoming tasks ignore waiting rows and all foreign-account reads", () => {
  withWindow(() => {
    const now = new Date("2026-06-04T09:50:00").getTime();
    const owner = "member-a";
    const reminder = new Date(now + 600_000).toISOString();
    const task = (id: string, waitUntil?: string): AloRecord => ({
      id,
      kind: "task",
      body: {
        title: id,
        done: false,
        notificationReminder: reminder,
        ...(waitUntil ? { waitUntil } : {}),
      },
      updatedAt: new Date(now).toISOString(),
      revision: 0,
      dirty: false,
      deleted: false,
    });
    setAloOwner(owner);
    writeRecords(owner, [task("visible"), task("manual", "manual"), task("later", "2026-06-05")]);
    assert.deepEqual(
      readSoon(owner, now).map((row) => row.label),
      ["visible"],
    );
    const upcoming = readSoon(owner, now)[0];
    const undo = completeIslandTask(upcoming, owner, getAloOwnerEpoch());
    assert.equal(
      readDashboardTaskViews(owner).find((row) => row.recordId === "visible")?.done,
      true,
    );
    undo();
    assert.equal(
      readDashboardTaskViews(owner).find((row) => row.recordId === "visible")?.done,
      false,
    );
    setAloOwner("member-b");
    assert.deepEqual(readSoon(owner, now), []);
  });
});
