import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { setAloOwner } from "../src/lib/alo-store";
import { PAGE_MEMORY_MS, recallPage, rememberPage } from "../src/lib/page-memory";

const NOW = Date.parse("2026-12-28T18:00:00Z");

test("a page opened again gets back what it showed last, for a few minutes", () => {
  setAloOwner("alex");
  rememberPage("programs:alex", { day: 6 }, NOW);
  assert.deepEqual(recallPage("programs:alex", NOW + 1000), { day: 6 });
  assert.equal(recallPage("season:alex", NOW + 1000), null);
  assert.equal(recallPage("programs:alex", NOW + PAGE_MEMORY_MS), null);
});

test("another account and a new sign-in start with an empty memory", () => {
  setAloOwner("alex");
  rememberPage("runs:alex", ["morning run"], NOW);
  setAloOwner("kim");
  assert.equal(recallPage("runs:alex", NOW), null);
  setAloOwner("alex");
  assert.equal(recallPage("runs:alex", NOW), null);

  rememberPage("runs:alex", ["evening run"], NOW);
  setAloOwner("alex", true);
  assert.equal(recallPage("runs:alex", NOW), null);
});

test("remembered pages stay in the open app and are named for their account", () => {
  const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  assert.doesNotMatch(read("lib/page-memory.ts"), /localStorage|sessionStorage|indexedDB/);
  for (const page of ["programs", "season", "battle-league", "run", "exercises", "calisthenics"])
    assert.match(
      read(`routes/_authenticated/${page}.tsx`),
      /usePageData\(\s*(?:user\.id|userId),[\s\S]{0,60}?"[a-z-]+",?\s*\)/,
      page,
    );
});
