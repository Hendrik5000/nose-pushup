import assert from "node:assert/strict";
import test from "node:test";
import { confirmMiraAction, miraActionCardKey } from "../src/lib/mira-action-confirmation";

const newGate = (): Parameters<typeof confirmMiraAction>[0] => ({ current: "ready" });

test("reentrant and repeated confirmation cannot write twice", () => {
  const gate = newGate();
  let writes = 0;
  const log = () => {};
  const write = () => {
    writes++;
    assert.equal(confirmMiraAction(gate, write, log), "ignored");
  };
  assert.equal(confirmMiraAction(gate, write, log), "saved");
  assert.equal(confirmMiraAction(gate, write, log), "ignored");
  assert.equal(writes, 1);
});

test("after a write failure the user can retry, without an incorrect activity", () => {
  const gate = newGate();
  let logged = 0;
  const log = () => {
    logged++;
  };
  assert.equal(
    confirmMiraAction(
      gate,
      () => {
        throw Error("write");
      },
      log,
    ),
    "error",
  );
  assert.equal(logged, 0);
  assert.equal(
    confirmMiraAction(gate, () => {}, log),
    "saved",
  );
  assert.equal(logged, 1);
});

test("a failing activity log never turns a successful save into a retry", () => {
  const gate = newGate();
  let writes = 0;
  const write = () => {
    writes++;
  };
  const log = () => {
    throw Error("log");
  };
  assert.equal(confirmMiraAction(gate, write, log), "saved");
  assert.equal(confirmMiraAction(gate, write, log), "ignored");
  assert.equal(writes, 1);
});

test("confirmation scope changes with a replaced proposal or owner, not a rerender", () => {
  const first = { type: "createAloEntry", kind: "task", title: "Plan", text: "Morgen" };
  const key = miraActionCardKey("owner-a", first);
  assert.equal(miraActionCardKey("owner-a", { ...first }), key);
  assert.notEqual(miraActionCardKey("owner-a", { ...first, text: "Heute" }), key);
  assert.notEqual(miraActionCardKey("owner-b", first), key);
});
