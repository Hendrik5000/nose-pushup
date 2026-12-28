import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readRoomPlan,
  roomPlanBody,
  sortedRoomPlans,
  roomPersonalTask,
  taskProposalBody,
  roomTaskProposalId,
} from "../src/lib/nexus-room-planning";
import type { AloRecord } from "../src/lib/alo-store";
test("game-night links are strictly from the game catalog; existing events still work", () => {
  const start = "2027-01-03T19:00:00.000Z";
  assert.equal(readRoomPlan(roomPlanBody("game", start, "chess")!)?.game?.game, "chess");
  assert.equal(roomPlanBody("game", start, "https://evil.test"), null);
  assert.equal(roomPlanBody("training", "invalid", ""), null);
  assert.equal(readRoomPlan({ starts: start })?.kind, "event");
});
test("calendar only lists selected room, sorts chronologically and filters past or invalid", () => {
  const event = (id: string, room_id: string, starts: string) => ({
    id,
    room_id,
    kind: "event",
    body: { title: id, starts },
  });
  const rows = [
    event("later", "r", "2027-01-05T19:00Z"),
    event("earlier", "r", "2027-01-03T19:00Z"),
    event("past", "r", "2026-01-03T19:00Z"),
    event("other", "x", "2027-01-01T19:00Z"),
    event("invalid", "r", "not a date"),
  ];
  const now = Date.parse("2027-01-01T00:00Z");
  assert.deepEqual(
    sortedRoomPlans(rows, "r", true, now).map((r) => r.id),
    ["earlier", "later"],
  );
  assert.deepEqual(
    sortedRoomPlans(rows, "r", false, now).map((r) => r.id),
    ["past", "earlier", "later", "invalid"],
  );
});
test("task proposal is explicit plain text and adoption never overwrites existing task", async () => {
  const body = taskProposalBody("  Bring Schläger mit  ", "msg")!;
  assert.equal(body.title, "Bring Schläger mit");
  assert.equal(taskProposalBody(" ", "msg"), null);
  const row = { id: "t", room_id: "r", kind: "info", body };
  const task = roomPersonalTask(row, "r", "Club", [])!;
  assert.equal(task.id, "room-task:t");
  assert.equal(roomPersonalTask(row, "other", "Club", []), null);
  assert.equal(
    roomPersonalTask(row, "r", "Club", [{ id: task.id, deleted: false } as AloRecord]),
    null,
  );
  assert.equal(roomPersonalTask({ ...row, body: { title: "normal" } }, "r", "Club", []), null);
  const id = await roomTaskProposalId("r", "u", "msg");
  assert.match(id, /^[a-f0-9-]{36}$/);
  assert.equal(id, await roomTaskProposalId("r", "u", "msg"));
  assert.notEqual(id, await roomTaskProposalId("x", "u", "msg"));
});
