import assert from "node:assert/strict";
import test from "node:test";
import { createBrowserNavigationGuard } from "../src/platform/navigation/browser-navigation-guard.ts";

test("Mira can observe a navigation without cancelling it; new navigation and close invalidate the observer", () => {
  const guard = createBrowserNavigationGuard();
  const idle = guard.observe("tab1");
  const other = guard.observe("tab2");
  const run = guard.begin("tab1");
  assert.equal(idle(), false);
  assert.equal(other(), true);
  const observed = guard.observe("tab1");
  assert.equal(run(), true);
  assert.equal(observed(), true);
  guard.invalidate("tab1");
  assert.equal(run(), false);
  assert.equal(observed(), false);
  assert.equal(guard.observe("tab1")(), true);
  assert.equal(observed(), false);
});
