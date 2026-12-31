import assert from "node:assert/strict";
import { test } from "node:test";
import { startFocus, stopFocus, configureFocus } from "../src/lib/focus-mode";
import { prepareIslandFocusStop, restoreIslandFocus } from "../src/lib/island-focus-undo";

const now = 1_000_000;
const options = { duration: 25 as const, allowedApps: ["mira" as const], filterDistractions: true };

test("the Island stops only the exact active timer displayed in its control", () => {
  const running = startFocus(now, options);
  assert.ok(running.endsAt);
  assert.deepEqual(prepareIslandFocusStop(running, running.endsAt, now), {
    before: running,
    stopped: stopFocus(running),
  });
  assert.equal(prepareIslandFocusStop(running, running.endsAt - 1, now), null);
  assert.equal(prepareIslandFocusStop(running, running.endsAt, running.endsAt), null);
  assert.equal(prepareIslandFocusStop({ endsAt: "invalid" }, running.endsAt, now), null);
});

test("focus undo retains the exact timer only while its stopped state is unchanged", () => {
  const running = startFocus(now, options);
  const change = prepareIslandFocusStop(running, running.endsAt!, now)!;
  assert.deepEqual(restoreIslandFocus(change.stopped, change, now + 500), running);
  assert.equal(restoreIslandFocus(startFocus(now + 100, options), change, now + 500), null);
  assert.equal(
    restoreIslandFocus(configureFocus({ ...options, duration: 45 }), change, now + 500),
    null,
  );
  assert.equal(restoreIslandFocus(null, change, now + 500), null);
  assert.equal(restoreIslandFocus(change.stopped, change, running.endsAt!), null);
});
