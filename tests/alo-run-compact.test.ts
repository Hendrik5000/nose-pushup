import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const route = readFileSync(
  new URL("../src/routes/_authenticated/run.tsx", import.meta.url),
  "utf8",
);

test("run setup and history are compact without moving actions out of the running console", () => {
  assert.match(route, /<details\s+className="alo-run-disclosure alo-run-goal"/);
  assert.match(route, /<details id=\{id\} data-nav-target="run-history"/);
  assert.equal((route.match(/\{distanceGoal\}/g) ?? []).length, 2);
  assert.match(route, /onClick=\{start\}/);
  assert.match(route, /onClick=\{togglePause\}/);
  assert.match(route, /onClick=\{finish\}/);
  assert.match(route, /onClick=\{\(\) => setTarget\(n\)\}/);
  assert.match(route, /!runsLoading && !runsError && runs\.length === 0/);
  assert.match(route, /<LoadProblem onRetry=\{\(\) => void loadRuns\(\)\}/);
});
