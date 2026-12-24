import test from "node:test";
import assert from "node:assert/strict";
import { taskCardSummary } from "../src/lib/alo-task-summary";
import type { AloBody, AloRecord } from "../src/lib/alo-store";
const today = "2026-12-23";
const row = (id: string, body: AloBody): AloRecord => ({
  id,
  body,
  kind: "task",
  deleted: false,
  dirty: true,
  revision: 1,
  updatedAt: "2026-12-23T12:00:00Z",
});
const summary = (body: AloBody, rows: AloRecord[] = []) =>
  taskCardSummary({ body, rows, today, deviceState: "denied" });
test("compact metadata is derived and missing fields aren't invented", () => {
  assert.deepEqual(summary({ title: "Aufgabe" }), {
    text: "",
    next: null,
    invalidChecklist: false,
  });
  assert.equal(
    summary({ estimateMinutes: 10, waitUntil: "manual", blockedByTaskId: "a" }, [
      row("a", { done: false }),
    ]).text,
    "Wartet auf Rückmeldung · 10 Min. · Voraussetzung offen",
  );
  assert.equal(
    summary({ waitUntil: "2026-12-23", blockedByTaskId: "missing", notificationReminder: "off" })
      .text,
    "Voraussetzung fehlt · Erinnerung aus",
  );
  assert.equal(
    summary({ waitUntil: "2026-12-24", blockedByTaskId: "a" }, [row("a", { done: true })]).text,
    "Wartet bis 24.12.2026 · Voraussetzung erledigt",
  );
});
test("device warning only for an actual scheduled reminder, no active reminder on completed item", () => {
  const due = "2026-12-24T11:00:00.000Z";
  assert.equal(summary({ due }).text, "Gerätehinweis nicht verfügbar");
  assert.match(
    summary({ notificationReminder: due }).text,
    /^Erinnerung:.*Gerätehinweis nicht verfügbar$/,
  );
  assert.equal(summary({ due, notificationReminder: "off" }).text, "Erinnerung aus");
  assert.equal(summary({ due, done: true }).text, "");
  assert.equal(summary({ due, notificationReminder: 42 }).text, "Erinnerung ungültig");
  assert.equal(
    taskCardSummary({ body: { due }, rows: [], today, deviceState: "enabled" }).text,
    "",
  );
});
test("marked next step and corrupt checklist visible without mutating body", () => {
  const body: AloBody = {
    taskChecklist: { steps: [{ id: "s", title: "Entwurf prüfen", done: false }], nextId: "s" },
  };
  const before = JSON.stringify(body);
  assert.equal(summary(body).next, "Entwurf prüfen");
  assert.equal(JSON.stringify(body), before);
  assert.equal(summary({ taskChecklist: { steps: "invalid" } }).invalidChecklist, true);
});
