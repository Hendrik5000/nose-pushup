import assert from "node:assert/strict";
import test from "node:test";
import { confirmMiraAction } from "../src/lib/mira-action-confirmation";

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
