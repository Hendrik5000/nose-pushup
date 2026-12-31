import {
  ALO_EVENT,
  ALO_REMOTE_EVENT,
  getAloOwner,
  getAloOwnerEpoch,
  readRecords,
  signalAlo,
  subscribeAloOwner,
  writeRecords,
  type AloBody,
  type AloRecord,
} from "./alo-store";
import { patchTaskCompletion, taskCompletionAt } from "./alo-task-completion";
import { taskDay } from "./alo-task-groups";
import { readTasks, saveTasks, type DashboardTask } from "./tasks";

export type DashboardTaskView = DashboardTask & {
  origin: "legacy" | "workspace";
  recordId: string;
  stamp: string;
  conflicted: boolean;
};

const importedId = (id: string) => `dashboard-legacy:${id}`;
const newId = (id: string) => `dashboard:${id}`;

const iso = (value: unknown) => {
  // A date without a timezone does not prove a completion moment.
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  )
    return undefined;
  const calendar = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  if (
    !Number.isFinite(calendar.getTime()) ||
    calendar.toISOString().slice(0, 10) !== value.slice(0, 10) ||
    Number(value.slice(11, 13)) >= 24 ||
    Number(value.slice(14, 16)) >= 60 ||
    Number(value.slice(17, 19)) >= 60
  )
    return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
};

const day = (body: AloBody) => {
  const value = taskDay(body);
  if (!value) return undefined;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
};

function legacyView(task: DashboardTask): DashboardTaskView {
  return {
    ...task,
    id: `legacy:${task.id}`,
    origin: "legacy",
    recordId: task.id,
    stamp: JSON.stringify(task),
    conflicted: false,
  };
}

function workspaceView(row: AloRecord): DashboardTaskView {
  return {
    id: `workspace:${row.id}`,
    title:
      typeof row.body.title === "string" && row.body.title.trim()
        ? row.body.title
        : "Aufgabe ohne Titel",
    done: !!row.body.done,
    createdAt: iso(row.body.taskCreatedAt) ?? "",
    due: day(row.body),
    doneAt: taskCompletionAt(row.body) ?? undefined,
    origin: "workspace",
    recordId: row.id,
    stamp: JSON.stringify(row),
    conflicted: !!row.conflict,
  };
}

function legacyRepresented(task: DashboardTask, records: ReadonlyMap<string, AloRecord>) {
  // Keep the old copy if an unrelated row occupies that deterministic ID. A
  // tombstone, however, must never resurrect the previously transferred task.
  const row = records.get(importedId(task.id));
  return !!row && row.kind === "task" && (row.deleted || row.body.legacyDashboardId === task.id);
}

/** Read both lists without uploading or modifying either. Imported tasks count
 * exactly once, including when a failed cleanup leaves an old device copy. */
export function combineDashboardTasks(
  legacy: readonly DashboardTask[],
  records: readonly AloRecord[],
): DashboardTaskView[] {
  const byId = new Map(records.map((row) => [row.id, row]));
  return [
    ...legacy.filter((task) => !legacyRepresented(task, byId)).map(legacyView),
    ...records.filter((row) => row.kind === "task" && !row.deleted).map(workspaceView),
  ];
}

const current = (owner: string, epoch: number) =>
  getAloOwner() === owner && getAloOwnerEpoch() === epoch;

export function readDashboardTaskViews(owner: string): DashboardTaskView[] {
  if (getAloOwner() !== owner) throw Error("Konto gewechselt.");
  return combineDashboardTasks(readTasks(window.localStorage, owner), readRecords(owner));
}

export function subscribeDashboardTasks(listener: () => void) {
  const unsubscribe = subscribeAloOwner(listener);
  for (const event of [ALO_EVENT, ALO_REMOTE_EVENT, "storage", "focus"])
    window.addEventListener(event, listener);
  return () => {
    unsubscribe();
    for (const event of [ALO_EVENT, ALO_REMOTE_EVENT, "storage", "focus"])
      window.removeEventListener(event, listener);
  };
}

const displayedFields = (task: DashboardTask) =>
  JSON.stringify([task.title, task.done, task.createdAt, task.due, task.doneAt]);

function initialBody(task: DashboardTask, legacy = false): AloBody {
  return {
    title: task.title,
    done: task.done,
    due: task.due ?? "",
    source: "Dashboard",
    ...(iso(task.createdAt) ? { taskCreatedAt: iso(task.createdAt) } : {}),
    ...(task.done && iso(task.doneAt) ? { taskCompletedAt: iso(task.doneAt) } : {}),
    ...(legacy
      ? {
          legacyDashboardId: task.id,
          ...(!iso(task.createdAt) && task.createdAt
            ? { legacyDashboardCreatedAt: task.createdAt }
            : {}),
          ...(task.done && !iso(task.doneAt) && task.doneAt
            ? { legacyDashboardCompletedAt: task.doneAt }
            : {}),
        }
      : {}),
  };
}

function newRecord(id: string, body: AloBody, at: string): AloRecord {
  return { id, kind: "task", body, updatedAt: at, revision: 0, dirty: true, deleted: false };
}

type TaskPlan = {
  legacy: DashboardTask[];
  records: AloRecord[];
  legacyChanged: boolean;
  workspaceChanged: boolean;
};

/** Compute only the exact changed rows, never write back a stale full list.
 * Workspace fields unknown to this widget and other record kinds stay intact. */
export function planDashboardTaskChanges(
  before: readonly DashboardTaskView[],
  after: readonly DashboardTask[],
  legacy: readonly DashboardTask[],
  records: readonly AloRecord[],
  now: number,
): TaskPlan {
  const at = new Date(now).toISOString();
  const live = new Map(combineDashboardTasks(legacy, records).map((view) => [view.id, view]));
  const next = new Map(after.map((task) => [task.id, task]));
  const old = new Map(before.map((task) => [task.id, task]));
  if (next.size !== after.length || old.size !== before.length)
    throw Error("Mehrdeutige Aufgabenliste. Bitte neu laden.");
  const legacyMap = new Map(legacy.map((task) => [task.id, task]));
  const recordMap = new Map(records.map((row) => [row.id, row]));
  let legacyChanged = false;
  let workspaceChanged = false;
  for (const previous of before) {
    const changed = next.get(previous.id);
    if (changed && displayedFields(changed) === displayedFields(previous)) continue;
    const verified = live.get(previous.id);
    if (!verified || verified.stamp !== previous.stamp || verified.conflicted)
      throw Error("Aufgabe hat sich geändert oder ist im Konflikt. Bitte neu laden.");
    if (changed && (changed.due !== previous.due || changed.createdAt !== previous.createdAt))
      throw Error("Fälligkeitsänderung hier nicht unterstützt.");
    if (previous.origin === "legacy") {
      const row = legacyMap.get(previous.recordId)!;
      if (!changed) legacyMap.delete(previous.recordId);
      else {
        const { doneAt: _removed, ...rest } = row;
        legacyMap.set(row.id, {
          ...rest,
          title: changed.title,
          done: changed.done,
          ...(changed.doneAt ? { doneAt: changed.doneAt } : {}),
        });
      }
      legacyChanged = true;
      continue;
    }
    const row = recordMap.get(previous.recordId)!;
    if (!changed) {
      recordMap.set(row.id, { ...row, body: {}, deleted: true, dirty: true, updatedAt: at });
    } else {
      let body = row.body;
      if (changed.done !== previous.done) {
        const stamp = changed.doneAt ? Date.parse(changed.doneAt) : now;
        const patched = patchTaskCompletion(body, previous.done, changed.done, stamp);
        if (!patched) throw Error("Erledigungsstatus hat sich geändert.");
        body = patched;
      }
      if (changed.title !== previous.title) body = { ...body, title: changed.title };
      recordMap.set(row.id, { ...row, body, dirty: true, updatedAt: at });
    }
    workspaceChanged = true;
  }
  for (const task of after) {
    if (old.has(task.id)) continue;
    const id = newId(task.id);
    if (!/^[A-Za-z0-9-]{4,64}$/.test(task.id) || recordMap.has(id) || !task.title.trim())
      throw Error("Neue Aufgabe konnte nicht eindeutig gespeichert werden.");
    recordMap.set(id, newRecord(id, initialBody(task), at));
    workspaceChanged = true;
  }
  return {
    legacy: [...legacyMap.values()],
    records: [...recordMap.values()],
    legacyChanged,
    workspaceChanged,
  };
}

export function saveDashboardTaskChanges(
  owner: string,
  epoch: number,
  before: readonly DashboardTaskView[],
  after: readonly DashboardTask[],
) {
  if (!current(owner, epoch)) throw Error("Konto gewechselt. Nicht gespeichert.");
  const legacy = readTasks(window.localStorage, owner);
  const records = readRecords(owner);
  const plan = planDashboardTaskChanges(before, after, legacy, records, Date.now());
  if (!current(owner, epoch)) throw Error("Konto gewechselt. Nicht gespeichert.");
  if (plan.workspaceChanged) writeRecords(owner, plan.records);
  if (plan.legacyChanged) {
    if (!current(owner, epoch))
      throw Error("Konto gewechselt. Lokale Änderungen nicht gespeichert.");
    try {
      saveTasks(window.localStorage, owner, plan.legacy);
    } catch {
      throw Error(
        plan.workspaceChanged
          ? "Arbeitsbereich gespeichert; lokale Änderungen nicht gespeichert. Bitte prüfen."
          : "Lokale Änderungen nicht gespeichert.",
      );
    }
    signalAlo();
  }
  if (!current(owner, epoch)) throw Error("Konto gewechselt. Gespeicherten Stand neu prüfen.");
}

/** Copy only still-visible legacy rows explicitly selected by the user. An
 * existing live row or tombstone is never overwritten. The caller first
 * persists the complete workspace copy, then removes only copied local rows. */
export function planDashboardTaskImport(
  selected: readonly DashboardTaskView[],
  legacy: readonly DashboardTask[],
  records: readonly AloRecord[],
  now: number,
): TaskPlan {
  const at = new Date(now).toISOString();
  const all = new Map(records.map((row) => [row.id, row]));
  const byId = new Map(legacy.map((task) => [task.id, task]));
  const seen = new Set<string>();
  for (const view of selected) {
    if (view.origin !== "legacy" || seen.has(view.recordId))
      throw Error("Mehrdeutige Übernahme. Bitte neu laden.");
    seen.add(view.recordId);
    const task = byId.get(view.recordId);
    if (!task || legacyView(task).stamp !== view.stamp || all.has(importedId(task.id)))
      throw Error("Aufgabe bereits vorhanden oder geändert. Keine Daten überschrieben.");
    const id = importedId(task.id);
    all.set(id, newRecord(id, initialBody(task, true), at));
  }
  return {
    legacy: legacy.filter((task) => !seen.has(task.id)),
    records: [...all.values()],
    legacyChanged: seen.size > 0,
    workspaceChanged: seen.size > 0,
  };
}

export function importDashboardTasks(
  owner: string,
  epoch: number,
  selected: readonly DashboardTaskView[],
) {
  if (!current(owner, epoch)) throw Error("Konto gewechselt. Nicht übernommen.");
  const plan = planDashboardTaskImport(
    selected,
    readTasks(window.localStorage, owner),
    readRecords(owner),
    Date.now(),
  );
  if (!current(owner, epoch)) throw Error("Konto gewechselt. Nicht übernommen.");
  if (!plan.workspaceChanged) return;
  writeRecords(owner, plan.records);
  if (!current(owner, epoch)) throw Error("Übernommen; lokale Sicherung bleibt erhalten.");
  try {
    saveTasks(window.localStorage, owner, plan.legacy);
  } catch {
    // Successful workspace rows suppress old copies without deleting them.
    throw Error("Übernommen; lokale Sicherung konnte nicht entfernt werden. Keine Daten verloren.");
  }
  signalAlo();
  if (!current(owner, epoch)) throw Error("Konto gewechselt. Übernommenen Stand neu prüfen.");
}
