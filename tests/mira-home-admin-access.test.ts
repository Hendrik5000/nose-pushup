import assert from "node:assert/strict";
import test from "node:test";
import { createMiraHomeAccessCheck } from "../src/lib/mira-home-admin-access.ts";
import { resolveLibraryAdminAccess } from "../src/lib/admin-access-status.ts";

test("exact admin grant only; denied is not a failure; unknown and errors are unavailable", async () => {
  for (const [result, expected] of [
    ["granted", "granted"],
    ["denied", "denied"],
    ["unavailable", "unavailable"],
    [true, "unavailable"],
    [null, "unavailable"],
  ] as const) {
    const events: unknown[] = [];
    const controller = createMiraHomeAccessCheck(
      "account-a",
      async () => result,
      (value) => events.push(value),
    );
    await controller.check();
    assert.deepEqual(events, [null, { userId: "account-a", status: expected }]);
  }
  let current = null;
  const controller = createMiraHomeAccessCheck(
    "account-a",
    async () => {
      throw Error("offline");
    },
    (result) => {
      current = result;
    },
  );
  await controller.check();
  assert.deepEqual(current, { userId: "account-a", status: "unavailable" });
});

test("hidden page or newer check invalidates a late grant", async () => {
  const events: unknown[] = [];
  const requests: Array<(status: unknown) => void> = [];
  const controller = createMiraHomeAccessCheck(
    "account-a",
    () => new Promise((resolve) => requests.push(resolve)),
    (result) => events.push(result),
  );
  const first = controller.check();
  controller.invalidate();
  requests[0]("granted");
  await first;
  assert.deepEqual(events, [null, null]);
  const second = controller.check();
  const third = controller.check();
  requests[2]("denied");
  await third;
  requests[1]("granted");
  await second;
  assert.deepEqual(events.at(-1), { userId: "account-a", status: "denied" });
});

test("unmounted account cannot publish late results and another account cannot inherit its grant", async () => {
  const events: unknown[] = [];
  let release!: (status: unknown) => void;
  const controller = createMiraHomeAccessCheck(
    "account-a",
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
    (result) => events.push(result),
  );
  const pending = controller.check();
  controller.dispose();
  release("granted");
  await pending;
  assert.deepEqual(events, [null]);
  assert.equal(
    resolveLibraryAdminAccess("account-b", { userId: "account-a", status: "granted" }),
    "pending",
  );
  assert.equal(
    resolveLibraryAdminAccess("account-a", { userId: "account-a", status: "granted" }),
    "granted",
  );
  assert.equal(
    resolveLibraryAdminAccess("account-a", { userId: "account-a", status: "denied" }),
    "denied",
  );
});
