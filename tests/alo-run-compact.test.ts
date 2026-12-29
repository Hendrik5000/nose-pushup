import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const route = read("routes/_authenticated/run.tsx");
const recorder = read("hooks/useRunRecorder.ts");
const styles = read("alo-run-compact.css");

test("everything a runner taps is in the console, in both looks", () => {
  assert.equal((route.match(/\{consoleView\}/g) ?? []).length, 2);
  // Before the start and during the run.
  assert.equal((route.match(/\{distanceGoal\}/g) ?? []).length, 2);
  assert.match(route, /onClick=\{begin\}/);
  assert.match(route, /onClick=\{togglePause\}/);
  assert.match(route, /onClick=\{\(\) => void finish\(\)\}/);
  assert.match(route, /onClick=\{\(\) => recorder\.setGoal\(n\)\}/);
  // The list would only push the buttons away while running.
  assert.equal((route.match(/\{!active && runHistory\(/g) ?? []).length, 2);
  assert.match(route, /data-nav-target="run-history"/);
});

test("no runs, loading and a failed read are told apart", () => {
  assert.match(route, /!runsLoading && !runsError && runs\.length === 0/);
  assert.match(route, /<LoadProblem onRetry=\{\(\) => void loadRuns\(\)\}/);
  assert.match(route, /<LoadWaiting onRetry=\{\(\) => void loadRuns\(\)\}/);
});

test("the location is only asked for between start and stop", () => {
  assert.equal((recorder.match(/watchPosition\(/g) ?? []).length, 1);
  assert.doesNotMatch(route, /geolocation/);
  // A pause, the end, a refusal and leaving the page switch it off.
  assert.equal((recorder.match(/\bstopGps\(\);/g) ?? []).length, 4);
  // The route is drawn here. No map service learns where someone runs.
  assert.doesNotMatch(route + read("components/run/RunRoute.tsx"), /https?:\/\//);
});

test("bars and the route move once and only for those who want that", () => {
  const [still, moving] = styles.split("@media (prefers-reduced-motion: no-preference)");
  assert.doesNotMatch(still, /animation:/);
  assert.match(moving, /html:not\(\[data-alo-motion="reduced"\]\)/);
  assert.doesNotMatch(moving, /infinite/);
});
