import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  canChangePush,
  resolvePushStatus,
  shouldReplaceExistingSubscription,
} from "../src/lib/push-settings-state";

test("push is active only with a live local subscription, the user's verified server row and device binding", () => {
  const valid = {
    supported: true,
    authenticated: true,
    subscribed: true,
    registrationVerified: true,
    ownerMatches: true,
  };
  assert.equal(resolvePushStatus(valid), "active");
  assert.equal(resolvePushStatus({ ...valid, ownerMatches: false }), "unregistered");
  assert.equal(resolvePushStatus({ ...valid, registrationVerified: false }), "unregistered");
  assert.equal(resolvePushStatus({ ...valid, registrationVerified: null }), "unknown");
  assert.equal(resolvePushStatus({ ...valid, subscribed: false }), "inactive");
  assert.equal(resolvePushStatus({ ...valid, authenticated: false }), "sign-in");
  assert.equal(resolvePushStatus({ ...valid, supported: false }), "unsupported");
});
test("unverified local endpoint is rotated only from explicit activation; unknown state is not writable", () => {
  assert.equal(shouldReplaceExistingSubscription("unregistered"), true);
  assert.equal(shouldReplaceExistingSubscription("unknown"), false);
  assert.equal(canChangePush("unknown"), false);
  assert.equal(canChangePush("checking"), false);
  assert.equal(canChangePush("unregistered"), true);
  const component = readFileSync("src/components/NotificationSettings.tsx", "utf8");
  assert.match(
    component,
    /\.select\("id"\)\s*\.eq\("user_id", user\.id\)\s*\.eq\("endpoint", sub\.endpoint\)/,
  );
  assert.match(component, /shouldReplaceExistingSubscription\(actual\.status\)/);
  assert.match(component, /PUSH_OWNER_KEY, userId/);
  assert.match(component, /onConflict: "user_id,endpoint"/);
  assert.match(component, /generation\.current === current/);
  assert.match(component, /sameOwner\(\)/);
});
