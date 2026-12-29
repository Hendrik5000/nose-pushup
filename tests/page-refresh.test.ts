import assert from "node:assert/strict";
import test from "node:test";
import {
  canRefreshPage,
  onPageRefresh,
  PULL_ARM,
  pullDistance,
  refreshPage,
} from "../src/lib/page-refresh.ts";

test("only a page with something to read can be refreshed, and one failure stops nobody", async () => {
  assert.equal(canRefreshPage(), false);
  const read: string[] = [];
  const good = () => read.push("good");
  const leave = [
    onPageRefresh(() => {
      throw new Error("Offline");
    }),
    onPageRefresh(good),
    onPageRefresh(good),
  ];
  assert.equal(canRefreshPage(), true);
  await refreshPage();
  assert.deepEqual(read, ["good", "good"]);
  leave[2]();
  await refreshPage();
  assert.equal(read.length, 3);
  for (const one of leave) one();
  assert.equal(canRefreshPage(), false);
});

test("scrolling up and moving sideways are no pull", () => {
  assert.equal(pullDistance(0, -80), null);
  assert.equal(pullDistance(80, 60), null);
  assert.equal(pullDistance(0, 5), null);
  assert.ok(pullDistance(0, 80)! < PULL_ARM);
  assert.ok(pullDistance(10, 160)! >= PULL_ARM);
  assert.ok(pullDistance(0, 9999)! < PULL_ARM + 25);
});
