import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeTaskChecklist,
  MAX_TASK_STEPS,
  patchTaskChecklist,
  readTaskChecklist,
  taskChecklistText,
} from "../src/lib/alo-task-checklist";

const start = { title: "Referat", done: false, due: "2026-12-24T10:00:00Z", privateField: "kept" };
const empty = readTaskChecklist(start)!;
const a = changeTaskChecklist(empty, { type: "add", id: "internal-a", title: "Lesen" })!;
const b = changeTaskChecklist(a, { type: "add", id: "internal-b", title: "Schreiben" })!;
const c = changeTaskChecklist(b, { type: "add", id: "internal-c", title: "Überarbeiten" })!;

test("three independent subtasks; toggles preserve parent fields and completion", () => {
  const parent = { ...start, taskChecklist: c };
  const change = patchTaskChecklist(parent, c, { type: "toggle", id: "internal-b", done: true })!;
  assert.equal(change.done, false);
  assert.equal(change.due, start.due);
  assert.equal(change.privateField, "kept");
  assert.deepEqual(
    readTaskChecklist(change)?.steps.map((s) => s.done),
    [false, true, false],
  );
  assert.deepEqual(
    c.steps.map((s) => s.done),
    [false, false, false],
  );
});

test("mark, move, persist and copy in order without IDs", () => {
  const marked = changeTaskChecklist(c, { type: "mark", id: "internal-c" })!;
  const moved = changeTaskChecklist(marked, { type: "move", id: "internal-c", direction: -1 })!;
  const reloaded = readTaskChecklist(JSON.parse(JSON.stringify({ taskChecklist: moved })))!;
  assert.deepEqual(
    reloaded.steps.map((s) => s.title),
    ["Lesen", "Überarbeiten", "Schreiben"],
  );
  assert.equal(reloaded.nextId, "internal-c");
  const done = changeTaskChecklist(reloaded, { type: "toggle", id: "internal-c", done: true })!;
  assert.equal(done.nextId, null);
  assert.equal(taskChecklistText(done), "- [ ] Lesen\n- [x] Überarbeiten\n- [ ] Schreiben");
});

test("a stale or malformed checklist cannot overwrite newer data", () => {
  assert.equal(
    patchTaskChecklist({ ...start, taskChecklist: c }, b, { type: "mark", id: "internal-b" }),
    null,
  );
  assert.equal(
    readTaskChecklist({ taskChecklist: { steps: [c.steps[0], c.steps[0]], nextId: null } }),
    null,
  );
  assert.equal(readTaskChecklist({ taskChecklist: { steps: c.steps, nextId: "missing" } }), null);
  assert.equal(
    patchTaskChecklist({ taskChecklist: "corrupt" }, empty, {
      type: "add",
      id: "new",
      title: "New",
    }),
    null,
  );
});

test("boundary actions, removal, invalid titles and max list length", () => {
  assert.equal(changeTaskChecklist(c, { type: "move", id: "internal-a", direction: -1 }), null);
  assert.equal(changeTaskChecklist(c, { type: "add", id: "internal-a", title: "duplicate" }), null);
  assert.equal(changeTaskChecklist(c, { type: "add", id: "new", title: "  " }), null);
  const full = {
    steps: Array.from({ length: MAX_TASK_STEPS }, (_, i) => ({
      id: String(i),
      title: String(i),
      done: false,
    })),
    nextId: "0",
  };
  assert.equal(changeTaskChecklist(full, { type: "add", id: "more", title: "too many" }), null);
  const removed = changeTaskChecklist(full, { type: "remove", id: "0" })!;
  assert.equal(removed.nextId, null);
  assert.equal(removed.steps.length, MAX_TASK_STEPS - 1);
});
