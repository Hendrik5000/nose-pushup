import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canChangeSharedPin,
  visibleSharedPins,
  type SharedPin,
} from "../src/lib/nexus-shared-pins.ts";
const row: SharedPin = {
  id: "m",
  user_id: "a",
  room_id: null,
  conversation_id: "dm",
  content: "hello",
  pinned_at: "2026-12-29T00:00:00Z",
};
test("only authors can change own pins within exact target", () => {
  const target = { kind: "dm" as const, id: "dm" };
  assert.equal(canChangeSharedPin(row, target, "a"), true);
  assert.equal(canChangeSharedPin(row, target, "b"), false);
  assert.equal(canChangeSharedPin(row, { kind: "room", id: "dm" }, "a"), false);
  assert.equal(canChangeSharedPin({ ...row, room_id: "else" }, target, "a"), false);
  assert.deepEqual(
    visibleSharedPins(
      [row, { ...row, conversation_id: "other" }, { ...row, pinned_at: "invalid" }],
      target,
    ),
    [row],
  );
});
