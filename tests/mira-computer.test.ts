import assert from "node:assert/strict";
import { test } from "node:test";
import { MiraComputer, COMPUTER_LIMITS } from "../src/lib/mira-computer/runtime";

test("computer really creates, reads, changes, counts and renames files", () => {
  const desk = new MiraComputer(() => true);
  const run = (args: unknown) => desk.run(args).output;
  assert.equal(run({ operation: "pwd" }), "/workspace");
  run({ operation: "mkdir", path: "notizen" });
  run({ operation: "cd", path: "notizen" });
  run({ operation: "write", path: "plan.txt", text: "Hallo Welt\nPlan" });
  run({ operation: "write", path: "plan.txt", mode: "append", text: " für Mira" });
  assert.equal(desk.readFile("/workspace/notizen/plan.txt"), "Hallo Welt\nPlan für Mira");
  assert.deepEqual(JSON.parse(run({ operation: "wc", path: "plan.txt" })), {
    bytes: 25,
    lines: 2,
    words: 5,
  });
  assert.deepEqual(JSON.parse(run({ operation: "search", path: "plan.txt", query: "Plan" })), {
    lines: [2],
    limited: false,
  });
  run({ operation: "rename", path: "/workspace/notizen", to: "/workspace/arbeit" });
  assert.equal(run({ operation: "pwd" }), "/workspace/arbeit");
  assert.equal(JSON.parse(run({ operation: "list" }))[0].path, "/workspace/arbeit/plan.txt");
  assert.deepEqual(JSON.parse(run({ operation: "read", path: "plan.txt", length: 5 })), {
    text: "Hallo",
    nextOffset: 5,
  });
  assert.ok(desk.snapshot().events.every((event) => event.ok));
});

test("paths, unknown arguments, credentials, shell and implicit overwrite fail closed", () => {
  const desk = new MiraComputer(() => true);
  const run = (args: unknown) => desk.run(args);
  run({ operation: "write", path: "plan", text: "original" });
  for (const path of [
    "/etc/passwd",
    "../plan",
    "/workspace/../plan",
    ".env",
    "api_key.txt",
    "sk-syntheticabcdefghijklmnop",
    "%2e",
    "a\\b",
  ]) {
    assert.throws(() => run({ operation: "write", path, text: "outside" }));
  }
  assert.throws(() => run({ operation: "shell", command: "ls" }));
  assert.throws(() => run({ operation: "pwd", command: "ls" }));
  assert.throws(() => run({ operation: "write", path: "plan", text: "replacement" }));
  assert.throws(() => run({ operation: "write", path: "other", text: "password=abcdefghijkl" }));
  assert.throws(() => run({ operation: "write", path: "other", text: "\u0000" }));
  assert.throws(() => run({ operation: "rename", path: "plan", to: "/workspace" }));
  assert.equal(desk.readFile("plan"), "original");
  assert.equal(desk.snapshot().entries.length, 1);
  assert.ok(desk.snapshot().events.some((event) => !event.ok));
  assert.ok(!JSON.stringify(desk.snapshot()).includes("original"));
});

test("memory and output are bounded and failed writes are atomic", () => {
  const desk = new MiraComputer(() => true);
  const run = (args: unknown) => desk.run(args);
  const text = "a".repeat(COMPUTER_LIMITS.fileBytes);
  for (let i = 0; i < 6; i++) run({ operation: "write", path: "file" + i, text });
  assert.throws(() => run({ operation: "write", path: "file6", text: "b" }));
  assert.throws(() => run({ operation: "write", path: "file0", text: "b", mode: "append" }));
  assert.throws(() =>
    run({ operation: "write", path: "file0", text: "é".repeat(9000), mode: "replace" }),
  );
  assert.throws(() => run({ operation: "read", path: "file0", length: 5000 }));
  assert.equal(JSON.parse(run({ operation: "read", path: "file0" }).output).text.length, 4000);
  assert.equal(desk.readFile("file0"), text);
});

test("abort, completion and stale ownership reject old leases", () => {
  let allowed = true;
  const desk = new MiraComputer(() => allowed);
  const stop = new AbortController();
  stop.abort();
  assert.throws(() => desk.run({ operation: "pwd" }, stop.signal));
  desk.run({ operation: "write", path: "note", text: "Mira" });
  desk.seal();
  assert.throws(() => desk.run({ operation: "pwd" }));
  assert.equal(desk.readFile("note"), "Mira");
  allowed = false;
  assert.throws(() => desk.readFile("note"));
  assert.throws(() => desk.snapshot());
  desk.revoke();
  allowed = true;
  assert.throws(() => desk.readFile("note"));
  assert.equal(new MiraComputer(() => true).snapshot().entries.length, 0);
});

test("command and node limits stop additional work", () => {
  const desk = new MiraComputer(() => true);
  for (let i = 0; i < COMPUTER_LIMITS.nodes; i++) {
    desk.run({ operation: "mkdir", path: "dir" + i });
  }
  assert.throws(() => desk.run({ operation: "mkdir", path: "overflow" }));
  while (desk.snapshot().calls < COMPUTER_LIMITS.calls) desk.run({ operation: "pwd" });
  assert.throws(() => desk.run({ operation: "pwd" }));
});
