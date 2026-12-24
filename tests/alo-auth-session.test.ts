import test from "node:test";
import assert from "node:assert/strict";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "../src/lib/alo-store";
import {
  observeAloAuthSession,
  resolveAloRouteSession,
  isAloRouteSessionCurrent,
} from "../src/lib/alo-auth-session";
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { resolve, promise };
}
test("sign-out invalidates pending account reads before new navigation and prevents restoration", async () => {
  observeAloAuthSession("SIGNED_IN", "a");
  const old = deferred<{ id: string } | null>();
  let count = 0;
  const pending = resolveAloRouteSession(() =>
    ++count === 1 ? old.promise : Promise.resolve(null),
  );
  const epoch = getAloOwnerEpoch();
  const events: number[] = [];
  const unsubscribe = subscribeAloOwner(() => events.push(getAloOwnerEpoch()));
  observeAloAuthSession("SIGNED_OUT", null);
  assert.equal(getAloOwner(), null);
  assert.equal(isAloRouteSessionCurrent("a", epoch), false);
  old.resolve({ id: "a" });
  assert.equal(await pending, null);
  assert.equal(getAloOwner(), null);
  assert.equal(events.length, 1);
  unsubscribe();
  assert.equal(await resolveAloRouteSession(async () => ({ id: "a" })), null);
});
test("A-B-A cannot restore an old route, same-account refresh does not reset epoch", async () => {
  observeAloAuthSession("SIGNED_IN", "a");
  const initial = await resolveAloRouteSession(async () => ({ id: "a" }));
  assert.ok(initial);
  observeAloAuthSession("TOKEN_REFRESHED", "a");
  assert.ok(isAloRouteSessionCurrent("a", initial.ownerEpoch));
  const first = deferred<{ id: string }>();
  let tries = 0;
  const load = resolveAloRouteSession(() =>
    ++tries === 1 ? first.promise : Promise.resolve({ id: "a" }),
  );
  observeAloAuthSession("SIGNED_IN", "b");
  assert.equal(getAloOwner(), "b");
  observeAloAuthSession("SIGNED_IN", "a");
  first.resolve({ id: "a" });
  const latest = await load;
  assert.ok(latest);
  assert.equal(tries, 2);
  assert.equal(isAloRouteSessionCurrent("a", initial.ownerEpoch), false);
  assert.equal(isAloRouteSessionCurrent("a", latest.ownerEpoch), true);
  observeAloAuthSession("SIGNED_OUT", null);
});
test("contradictory session result cannot replace the account established by auth events", async () => {
  observeAloAuthSession("SIGNED_IN", "b");
  const result = await resolveAloRouteSession(async () => ({ id: "a" }));
  assert.equal(result, null);
  assert.equal(getAloOwner(), "b");
  observeAloAuthSession("SIGNED_OUT", null);
});

test("initial-session changes are observed and a thrown read fails closed", async () => {
  observeAloAuthSession("INITIAL_SESSION", "a");
  const a = await resolveAloRouteSession(async () => ({ id: "a" }));
  assert.ok(a);
  observeAloAuthSession("INITIAL_SESSION", "b");
  assert.equal(isAloRouteSessionCurrent("a", a.ownerEpoch), false);
  assert.equal(getAloOwner(), "b");
  assert.equal(
    await resolveAloRouteSession(async () => {
      throw new Error("offline");
    }),
    null,
  );
  assert.equal(getAloOwner(), null);
});
