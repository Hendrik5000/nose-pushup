import assert from "node:assert/strict";
import { test } from "node:test";
import { createClubAccountScope } from "../src/lib/club-account-scope";
test("account changes invalidate requests and the previous account's mutation completion", () => {
  const scope = createClubAccountScope();
  scope.setIdentity("a");
  const old = scope.snapshot(),
    load = scope.beginLoad();
  assert.equal(scope.isCurrent(old), true);
  scope.setIdentity("b");
  assert.equal(scope.isLoadCurrent(load), false);
  assert.equal(scope.isCurrent(old), false);
  const current = scope.snapshot();
  assert.equal(scope.isCurrent(current), true);
  scope.setIdentity(null);
  scope.setIdentity("b");
  assert.equal(scope.isCurrent(current), false);
});
test("newer loads supersede older ones even without changing the user", () => {
  const scope = createClubAccountScope();
  scope.setIdentity("a");
  const first = scope.beginLoad();
  const second = scope.beginLoad();
  assert.equal(scope.isLoadCurrent(first), false);
  assert.equal(scope.isLoadCurrent(second), true);
  assert.equal(scope.setIdentity("a"), false);
  assert.equal(scope.isLoadCurrent(second), true);
  scope.invalidate();
  assert.equal(scope.isLoadCurrent(second), false);
});
