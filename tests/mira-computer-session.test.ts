import assert from "node:assert/strict";
import { test } from "node:test";
import { setAloOwner } from "../src/lib/alo-store";
import {
  beginMiraComputer,
  getMiraComputerSnapshot,
  readMiraComputerFile,
} from "../src/lib/mira-computer/session";

test("actual Alo account and task lifecycle isolates the computer", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  try {
    setAloOwner("owner-a");
    assert.throws(() => beginMiraComputer("owner-b", 1));
    const previous = beginMiraComputer("owner-a", 1);
    previous.run({ operation: "write", path: "note.txt", text: "private A" });
    const first = getMiraComputerSnapshot("owner-a")!;
    assert.equal(readMiraComputerFile("owner-a", first, "note.txt"), "private A");
    assert.equal(getMiraComputerSnapshot("owner-b"), null);
    assert.throws(() => readMiraComputerFile("owner-b", first, "note.txt"));
    previous.seal();
    const sealed = getMiraComputerSnapshot("owner-a")!;
    assert.equal(readMiraComputerFile("owner-a", sealed, "note.txt"), "private A");
    assert.throws(() => previous.run({ operation: "pwd" }));

    setAloOwner("owner-b");
    assert.equal(getMiraComputerSnapshot("owner-a"), null);
    const next = beginMiraComputer("owner-b", 1);
    assert.equal(getMiraComputerSnapshot("owner-b")!.entries.length, 0);
    previous.revoke();
    next.run({ operation: "write", path: "note.txt", text: "private B" });
    assert.throws(() => readMiraComputerFile("owner-a", first, "note.txt"));

    setAloOwner("owner-a");
    const fresh = beginMiraComputer("owner-a", 2);
    assert.equal(getMiraComputerSnapshot("owner-a")!.entries.length, 0);
    assert.throws(() => previous.run({ operation: "pwd" }));
    assert.throws(() => next.run({ operation: "pwd" }));
    fresh.run({ operation: "pwd" });
    setAloOwner("owner-a", true);
    assert.throws(() => fresh.run({ operation: "pwd" }));
    assert.equal(getMiraComputerSnapshot("owner-a"), null);
  } finally {
    setAloOwner(null);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
