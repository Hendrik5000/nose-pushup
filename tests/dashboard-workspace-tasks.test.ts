import test from "node:test";
import assert from "node:assert/strict";
import {
  combineDashboardTasks,
  importDashboardTasks,
  planDashboardTaskChanges,
  planDashboardTaskImport,
  readDashboardTaskViews,
  saveDashboardTaskChanges,
} from "../src/lib/dashboard-workspace-tasks";
import {
  getAloOwnerEpoch,
  readRecords,
  setAloOwner,
  writeRecords,
  type AloRecord,
} from "../src/lib/alo-store";
import {
  readTasks,
  saveTasks,
  tasksStorageKey,
  toggleTask,
  type DashboardTask,
} from "../src/lib/tasks";

const at = "2026-12-29T15:00:00.000Z";
const now = Date.parse("2026-12-31T02:00:00.000Z");
const local = (id: string, title: string, done = false): DashboardTask => ({
  id,
  title,
  done,
  createdAt: at,
  due: "2027-01-03",
  ...(done ? { doneAt: at } : {}),
});
const row = (
  id: string,
  body: Record<string, unknown>,
  extras: Partial<AloRecord> = {},
): AloRecord => ({
  id,
  kind: "task",
  body,
  revision: 3,
  dirty: false,
  deleted: false,
  updatedAt: at,
  ...extras,
});

test("dashboard lists both actual sources, not other records, duplicate imports or deleted tasks", () => {
  const legacy = [
    local("task-one", "Old", true),
    local("task-two", "Local"),
    local("task-three", "Collision"),
    local("task-four", "Deleted"),
  ];
  const records = [
    row("dashboard-legacy:task-one", {
      title: "Imported",
      done: true,
      taskCompletedAt: at,
      legacyDashboardId: "task-one",
    }),
    row("mira-task", { title: "Mira", due: "2027-01-02", done: false, taskCreatedAt: at }),
    row("dashboard-legacy:task-three", { title: "Another record" }, { kind: "note" }),
    row("dashboard-legacy:task-four", {}, { deleted: true }),
    row("already-deleted", {}, { deleted: true }),
    row("unknown-stamp", {
      title: "Unknown",
      done: true,
      taskCompletedAt: "yesterday",
      due: "2027-02-31",
    }),
  ];
  const view = combineDashboardTasks(legacy, records);
  assert.deepEqual(
    view.map((task) => task.title),
    ["Local", "Collision", "Imported", "Mira", "Unknown"],
  );
  assert.equal(view.filter((task) => task.done).length, 2);
  assert.equal(view.find((task) => task.title === "Imported")?.doneAt, at);
  assert.equal(view.find((task) => task.title === "Mira")?.due, "2027-01-02");
  assert.equal(view.find((task) => task.title === "Unknown")?.due, undefined);
  assert.equal(view.find((task) => task.title === "Unknown")?.doneAt, undefined);
  assert.deepEqual(legacy[0], local("task-one", "Old", true));
});

test("new Dashboard tasks enter the same workspace without moving or changing old local tasks", () => {
  const legacy = [local("task-old", "Old local")];
  const records = [row("mira-task", { title: "Mira", source: "Mira", notes: "keep me" })];
  const before = combineDashboardTasks(legacy, records);
  const added = local("task-new", "New");
  const plan = planDashboardTaskChanges(before, [...before, added], legacy, records, now);
  assert.equal(plan.legacyChanged, false);
  assert.equal(plan.workspaceChanged, true);
  assert.deepEqual(plan.legacy, legacy);
  assert.deepEqual(plan.records[0], records[0]);
  assert.deepEqual(plan.records[1], {
    id: "dashboard:task-new",
    kind: "task",
    body: { title: "New", due: "2027-01-03", done: false, source: "Dashboard", taskCreatedAt: at },
    revision: 0,
    dirty: true,
    deleted: false,
    updatedAt: new Date(now).toISOString(),
  });
});

test("workspace changes preserve unshown fields and actual completion time, while keeping unrelated new records", () => {
  const legacy = [local("task-old", "Local")];
  const records = [
    row("mira", {
      title: "Mira",
      due: "2027-01-03T13:00:00.000Z",
      done: false,
      notes: "keep",
      waitUntil: "2027-01-01",
      tag: "important",
    }),
  ];
  const before = combineDashboardTasks(legacy, records);
  const after = before.map((task) =>
    task.origin === "workspace" ? { ...task, done: true, doneAt: at, title: "Renamed" } : task,
  );
  const later = row("new-other", { title: "Other", done: false });
  const result = planDashboardTaskChanges(before, after, legacy, [...records, later], now);
  assert.deepEqual(result.records[0].body, {
    title: "Renamed",
    due: "2027-01-03T13:00:00.000Z",
    done: true,
    notes: "keep",
    tag: "important",
    taskCompletedAt: at,
  });
  assert.equal(result.records[0].revision, 3);
  assert.equal(result.records[0].dirty, true);
  assert.deepEqual(result.records[1], later);
  const refreshed = combineDashboardTasks(legacy, result.records);
  const reopened = refreshed.map((v) =>
    v.recordId === "mira" ? { ...v, done: false, doneAt: undefined } : v,
  );
  const reopenedPlan = planDashboardTaskChanges(refreshed, reopened, legacy, result.records, now);
  assert.equal(reopenedPlan.records[0].body.taskCompletedAt, undefined);
  assert.equal(reopenedPlan.records[0].body.notes, "keep");
});

test("stale or conflicting rows are never overwritten or deleted; local edits only affect the local list", () => {
  const legacy = [local("task-old", "Local")];
  const records = [row("mira", { title: "Mira", done: false })];
  const before = combineDashboardTasks(legacy, records);
  const updated = [row("mira", { title: "Changed in another view" }, { revision: 4 })];
  assert.throws(
    () =>
      planDashboardTaskChanges(
        before,
        before.filter((v) => v.recordId !== "mira"),
        legacy,
        updated,
        now,
      ),
    /geändert/,
  );
  const conflict = row(
    "mira",
    { title: "Mira" },
    { conflict: { revision: 4, body: { title: "Other" }, deleted: false, updatedAt: at } },
  );
  const withConflict = combineDashboardTasks(legacy, [conflict]);
  assert.throws(
    () =>
      planDashboardTaskChanges(
        withConflict,
        withConflict.filter((v) => v.origin !== "workspace"),
        legacy,
        [conflict],
        now,
      ),
    /Konflikt/,
  );
  const localEdit = toggleTask(before, "legacy:task-old");
  const plan = planDashboardTaskChanges(before, localEdit, legacy, records, now);
  assert.equal(plan.legacyChanged, true);
  assert.equal(plan.workspaceChanged, false);
  assert.equal(plan.legacy[0].done, true);
  assert.deepEqual(plan.records, records);
});

test("legacy import copies only selected rows, preserves the real stamps and refuses all collisions", () => {
  const legacy = [
    local("task-old", "Old", true),
    {
      ...local("task-unknown", "Unclear", true),
      createdAt: "unknown",
      doneAt: "2026-12-29T15:00:00",
    },
    local("task-keep", "Keep"),
  ];
  const records = [row("mira", { title: "Mira" })];
  const before = combineDashboardTasks(legacy, records);
  const plan = planDashboardTaskImport(
    before.filter((task) => ["task-old", "task-unknown"].includes(task.recordId)),
    legacy,
    records,
    now,
  );
  assert.deepEqual(plan.legacy, [legacy[2]]);
  assert.equal(plan.records[1].body.taskCompletedAt, at);
  assert.equal(plan.records[1].body.legacyDashboardId, "task-old");
  assert.equal(plan.records[2].body.taskCompletedAt, undefined);
  assert.equal(plan.records[2].body.legacyDashboardCompletedAt, "2026-12-29T15:00:00");
  assert.equal(plan.records[2].body.legacyDashboardCreatedAt, "unknown");
  assert.equal(combineDashboardTasks(legacy, plan.records).length, 4);
  assert.throws(
    () => planDashboardTaskImport([before[0]], legacy, plan.records, now),
    /bereits vorhanden/,
  );
  assert.throws(
    () =>
      planDashboardTaskImport(
        [before[0]],
        legacy,
        [...records, row("dashboard-legacy:task-old", {}, { deleted: true })],
        now,
      ),
    /bereits vorhanden/,
  );
  assert.throws(
    () =>
      planDashboardTaskImport(
        [before[0]],
        [{ ...legacy[0], title: "Changed" }, ...legacy.slice(1)],
        records,
        now,
      ),
    /geändert/,
  );
});

test("actual account-scoped store: read is passive, import is explicit, A→B→A stale actions denied", () => {
  const data = new Map<string, string>();
  let blockLegacy = false;
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (blockLegacy && key === tasksStorageKey("account-a")) throw Error("quota");
      data.set(key, value);
    },
  };
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: storage, dispatchEvent: () => true },
  });
  try {
    setAloOwner("account-a");
    const aEpoch = getAloOwnerEpoch();
    const legacy = [local("task-old", "A legacy", true)];
    saveTasks(storage, "account-a", legacy);
    saveTasks(storage, "account-b", [local("task-b", "B only")]);
    writeRecords("account-a", [row("mira", { title: "A workspace" })]);
    writeRecords("account-b", [row("mira", { title: "B workspace" })]);
    const snapshot = new Map(data);
    const before = readDashboardTaskViews("account-a");
    assert.deepEqual(data, snapshot);
    assert.deepEqual(
      before.map((v) => v.title),
      ["A legacy", "A workspace"],
    );
    saveDashboardTaskChanges("account-a", aEpoch, before, [...before, local("task-new", "A new")]);
    assert.deepEqual(readTasks(storage, "account-a"), legacy);
    assert.equal(
      readRecords("account-a").find((row) => row.id === "dashboard:task-new")?.body.title,
      "A new",
    );
    blockLegacy = true;
    assert.throws(
      () =>
        importDashboardTasks(
          "account-a",
          aEpoch,
          before.filter((v) => v.origin === "legacy"),
        ),
      /lokale Sicherung/,
    );
    assert.deepEqual(readTasks(storage, "account-a"), legacy);
    assert.equal(
      readDashboardTaskViews("account-a").filter((v) => v.title === "A legacy").length,
      1,
    );
    setAloOwner("account-b");
    assert.deepEqual(
      readDashboardTaskViews("account-b").map((v) => v.title),
      ["B only", "B workspace"],
    );
    assert.throws(() => readDashboardTaskViews("account-a"), /Konto gewechselt/);
    setAloOwner("account-a");
    assert.throws(
      () => saveDashboardTaskChanges("account-a", aEpoch, before, []),
      /Konto gewechselt/,
    );
    assert.throws(
      () =>
        importDashboardTasks(
          "account-a",
          aEpoch,
          before.filter((v) => v.origin === "legacy"),
        ),
      /Konto gewechselt/,
    );
    assert.deepEqual(
      readRecords("account-b").map((r) => r.body.title),
      ["B workspace"],
    );
  } finally {
    setAloOwner(null);
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
