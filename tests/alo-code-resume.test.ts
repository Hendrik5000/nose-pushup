import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { hasUnsavedWork } from "../src/components/alo-code/unsaved";
import { ALO_CODE_CONTINUE_TASK } from "../src/lib/alo-code/resume";

test("interrupted work remains unsaved even when no file edit was staged yet", () => {
  const clean = {
    busy: null,
    changes: [],
    published: false,
    work: null,
    interruption: null,
  } as const;
  const empty = { ...clean, changes: [] };
  assert.equal(hasUnsavedWork(empty), false);
  for (const interruption of ["limit", "error", "stopped", "repair"] as const)
    assert.equal(hasUnsavedWork({ ...empty, interruption }), true);
  assert.equal(hasUnsavedWork({ ...empty, busy: "running" }), true);
});

test("resuming only prepares a composer draft; file and provider consent are required again", () => {
  assert.match(ALO_CODE_CONTINUE_TASK, /letzten Auftrag fort/);
  const page = readFileSync(
    new URL("../src/components/alo-code/AloCodePage.tsx", import.meta.url),
    "utf8",
  );
  const prepare = page.slice(page.indexOf("const prepareResume"), page.indexOf("const start"));
  assert.match(prepare, /draft.trim\(\)/);
  assert.match(prepare, /state.interruption === "repair"/);
  assert.match(prepare, /write\(ALO_CODE_CONTINUE_TASK\)/);
  assert.match(prepare, /if \(available\) setAsking\(model\)/);
  assert.doesNotMatch(prepare, /\.run\(|askMiraModel|complete\(|fetch\(/);
  assert.match(page, /bisherige Arbeitsverlauf und bereits\s+gelesene/);
  const session = readFileSync(new URL("../src/lib/alo-code/session.ts", import.meta.url), "utf8");
  assert.match(session, /interruption: "error"/);
  assert.match(session, /interruption: "limit"/);
  assert.match(session, /interruption: "stopped"/);
  assert.match(session, /if \(before && this.live === live\) [\s\S]*interruption: "repair"/);
  assert.match(session, /interruption: null/);
});
