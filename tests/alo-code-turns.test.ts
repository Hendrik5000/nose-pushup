import assert from "node:assert/strict";
import test from "node:test";
import { tokenLink } from "../src/lib/alo-code/github";
import type { LogEntry } from "../src/lib/alo-code/session";
import { codeStage, codeTurns } from "../src/lib/alo-code/turns";
import { workSummary, workTime } from "../src/lib/work-steps";

const log = (...entries: Array<[LogEntry["kind"], string]>): LogEntry[] =>
  entries.map(([kind, text], index) => ({ id: index + 1, kind, text, at: index * 1000 }));

test("every task keeps its own steps and its own answer", () => {
  const [first, second] = codeTurns(
    log(
      ["task", "Begrüße höflicher"],
      ["answer", "Ich sehe erst nach."],
      ["step", "Gelesen: src/hallo.ts"],
      ["failed", "edit_file: old_text kommt nicht vor."],
      ["step", "Geändert: src/hallo.ts"],
      ["answer", "Fertig."],
      ["task", "Und jetzt?"],
      ["note", "Angehalten. Bisherige Entwürfe bleiben erhalten."],
    ),
  );
  assert.equal(first.answer, "Fertig.");
  assert.equal(first.closing, "");
  assert.deepEqual(
    first.steps.map(({ kind, text }) => [kind, text]),
    [
      ["note", "Ich sehe erst nach."],
      ["file", "Gelesen: src/hallo.ts"],
      ["failed", "old_text kommt nicht vor."],
      ["edit", "Geändert: src/hallo.ts"],
    ],
  );
  assert.equal(first.endedAt - first.startedAt, 5000);
  assert.equal(second.answer, "");
  assert.match(second.closing, /^Angehalten/);
});

test("an answer in several parts stays one answer", () => {
  const [turn] = codeTurns(log(["task", "a"], ["answer", "Teil 1"], ["answer", "Teil 2"]));
  assert.equal(turn.answer, "Teil 1\n\nTeil 2");
  assert.deepEqual(turn.steps, []);
});

test("a stage counts only once it has really happened", () => {
  const state = {
    log: log(["task", "a"]),
    changes: [{ path: "a", before: "", after: "b" }],
    published: true,
    work: { branch: "x", commit: "c", url: "https://github.com/a/b/pull/1" },
    checks: null,
    busy: null,
  } as unknown as Parameters<typeof codeStage>[0];
  const job = { name: "Tests", steps: [], log: "" };
  const stage = (part: object) => codeStage({ ...state, ...part });
  assert.equal(stage({ log: [] }), 0);
  assert.equal(stage({ changes: [] }), 1);
  assert.equal(stage({ busy: "running" }), 1);
  assert.equal(stage({ published: false }), 2);
  assert.equal(stage({ work: { ...state.work, url: "" } }), 2);
  assert.equal(stage({}), 3);
  assert.equal(stage({ checks: [] }), 3, "no test at all is not a passed test");
  assert.equal(stage({ checks: [{ ...job, state: "running" }] }), 3);
  assert.equal(stage({ checks: [{ ...job, state: "passed" }] }), 4);
});

test("times and the way to a token", () => {
  assert.equal(workTime(42_300), "0:42");
  assert.equal(workTime(725_000), "12:05");
  assert.equal(workTime(-5), "0:00");
  assert.equal(workSummary(1, 60_000), "1 Schritt in 1:00 Min.");
  const link = new URL(tokenLink("https://github.com/alex/app"));
  assert.equal(link.searchParams.get("target_name"), "alex");
  assert.equal(link.searchParams.get("contents"), "write");
  assert.equal(new URL(tokenLink("halb")).searchParams.has("target_name"), false);
});
