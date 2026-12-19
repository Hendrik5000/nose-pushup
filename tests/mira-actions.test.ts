import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getStoredThemeMode, applyThemeMode } from "../src/lib/theme";
import { setAloOwner, putAlo, listAlo, saveMiraGrants } from "../src/lib/alo-store";
import {
  confirmAction,
  notesForMira,
  previewMode,
  previewTask,
  undoAction,
  openTask,
} from "../src/lib/mira-actions";

const user = "alice";
const data = new Map<string, string>();
const root = { dataset: { themeMode: "system" }, style: { setProperty() {} } };
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => data.set(key, value),
};
beforeEach(() => {
  data.clear();
  setAloOwner(user);
  root.dataset.themeMode = "system";
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), { localStorage: { ...storage } }),
    document: {
      documentElement: root,
      querySelectorAll: () => [],
      createElement: () => ({ setAttribute() {} }),
      head: { appendChild() {} },
    },
  });
});
test("mode preview is inert, confirmation persists, undo restores system", () => {
  const plan = previewMode(user, "dark");
  assert.equal(data.size, 0);
  const result = confirmAction(plan);
  assert.equal(getStoredThemeMode(), "dark");
  assert.equal(root.dataset.themeMode, "dark");
  undoAction(result);
  assert.equal(getStoredThemeMode(), "system");
  assert.equal(root.dataset.themeMode, "system");
});
test("blocked storage never reports success or leaves a visual change", () => {
  window.localStorage.setItem = () => {
    throw new Error("quota");
  };
  assert.throws(() => confirmAction(previewMode(user, "light")), /dauerhaft/);
  assert.equal(root.dataset.themeMode, "system");
});
test("mode undo preserves subsequent changes", () => {
  const result = confirmAction(previewMode(user, "light"));
  applyThemeMode("dark");
  assert.throws(() => undoAction(result));
  assert.equal(getStoredThemeMode(), "dark");
});
test("training permission and account are checked again at confirmation", () => {
  putAlo("note", { text: "Laufen" });
  assert.equal(notesForMira(user).notes.length, 0);
  saveMiraGrants({ training: true, rooms: [] });
  const plan = previewTask(user, notesForMira(user).notes[0]);
  saveMiraGrants({ training: false, rooms: [] });
  assert.throws(() => confirmAction(plan), /Freigabe/);
  saveMiraGrants({ training: true, rooms: [] });
  setAloOwner("bob");
  assert.throws(() => confirmAction(plan), /Konto/);
  assert.throws(() => notesForMira(user), /Konto/);
  assert.equal(listAlo("task", user).length, 0);
});
test("changed note invalidates the preview without creating a task", () => {
  const note = putAlo("capture", { title: "Alt" });
  const plan = previewTask(user, notesForMira(user).notes[0]);
  putAlo("capture", { title: "Neu" }, note.id);
  assert.throws(() => confirmAction(plan), /geändert/);
  assert.equal(listAlo("task").length, 0);
});
function createTask() {
  const note = putAlo("capture", { title: "Einkaufen", text: "privat" });
  const plan = previewTask(user, notesForMira(user).notes[0]);
  assert.equal(listAlo("task").length, 0);
  const result = confirmAction(plan);
  if (result.kind !== "task") assert.fail();
  assert.deepEqual(listAlo("task")[0].body, {
    title: "Einkaufen",
    done: false,
    source: "Mira",
    sourceNoteId: note.id,
  });
  return result;
}
test("opens the saved task by id and removes only that task on undo", () => {
  const result = createTask();
  assert.throws(() => openTask(result), /nicht verfügbar/);
  let detail;
  window.addEventListener("alo-open-task", (event) => {
    detail = (event as CustomEvent).detail;
    event.preventDefault();
  });
  openTask(result);
  assert.deepEqual(detail, { userId: user, id: result.task.id });
  const other = putAlo("task", { title: "Andere" });
  undoAction(result);
  assert.deepEqual(listAlo("task"), [other]);
  assert.equal(listAlo("capture").length, 1);
});
test("edited tasks survive undo", () => {
  const result = createTask();
  putAlo("task", { ...result.task.body, done: true }, result.task.id);
  assert.throws(() => undoAction(result), /geändert/);
  assert.equal(listAlo("task")[0].body.done, true);
});
