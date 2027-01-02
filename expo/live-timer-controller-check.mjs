import assert from "node:assert/strict";
import { createLiveTimerController } from "./live-timer-controller.js";

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
let sequence = 0;
const setup = (overrides = {}) => {
  let time = 10_000,
    current = true,
    allowed = true,
    calls = [];
  const c = createLiveTimerController({
    bridge: {
      showCountdown: async (id, deadline) => {
        calls.push(["show", id, deadline]);
        return "posted";
      },
      cancelCountdown: async (id) => {
        calls.push(["cancel", id]);
        return true;
      },
    },
    permission: async () => allowed,
    current: () => current,
    now: () => time,
    newToken: () => "synthetic-token-" + ++sequence,
    ...overrides,
  });
  return {
    c,
    calls,
    setTime: (n) => (time = n),
    revoke: () => (current = false),
    deny: () => (allowed = false),
  };
};
let test = setup();
assert.equal(await test.c.start(120_000), "posted");
const id = test.calls[0][1];
assert.equal(await test.c.start(120_000), "inactive");
assert.equal(await test.c.update(120_000), "posted");
assert.equal(test.calls.length, 1, "same deadline does not re-notify");
assert.equal(await test.c.update(150_000), "posted");
assert.deepEqual(test.calls[1], ["show", id, 150_000]);
test.setTime(160_000);
assert.equal(await test.c.update(150_000), "expired");
assert.deepEqual(test.calls.at(-1), ["cancel", id]);

test = setup();
test.deny();
assert.equal(await test.c.start(20_000), "denied");
assert.equal(test.calls.length, 0);
assert.equal(await test.c.start(999_999), "inactive");

const gate = deferred();
test = setup({ permission: () => gate.promise });
const first = test.c.start(20_000);
await test.c.dispose();
gate.resolve(true);
assert.equal(await first, "stale");
assert(!test.calls.some((x) => x[0] === "show"));

const posted = deferred(),
  calls = [];
test = setup({
  bridge: {
    showCountdown: (id, deadline) => {
      calls.push(["show", id, deadline]);
      return posted.promise;
    },
    cancelCountdown: async (id) => {
      calls.push(["cancel", id]);
      return true;
    },
  },
});
const work = test.c.start(20_000);
await Promise.resolve();
await Promise.resolve();
await Promise.resolve();
assert.equal(calls[0][0], "show");
const stopping = test.c.dispose();
posted.resolve("posted");
assert.equal(await work, "stale");
await stopping;
assert(calls.some((x) => x[0] === "cancel" && x[1] === calls[0][1]));

test = setup();
await test.c.start(20_000);
test.revoke();
assert.equal(await test.c.update(25_000), "stale");
await test.c.dispose();
assert.equal(test.calls.at(-1)[0], "cancel");
let dismissedPosts = [],
  dismissedCancels = [];
test = setup({
  bridge: {
    showCountdown: async (id, deadline) => {
      dismissedPosts.push([id, deadline]);
      return dismissedPosts.length === 2 ? "dismissed" : "posted";
    },
    cancelCountdown: async (id) => {
      dismissedCancels.push(id);
      return true;
    },
  },
});
assert.equal(await test.c.start(20_000), "posted");
assert.equal(await test.c.update(25_000), "dismissed");
assert.equal(await test.c.update(30_000), "inactive");
assert.equal(dismissedPosts.length, 2);
assert.equal(dismissedCancels[0], dismissedPosts[0][0]);
assert.equal(await test.c.start(30_000), "posted");
assert.notEqual(dismissedPosts[0][0], dismissedPosts[2][0]);
await test.c.dispose();
console.log(
  "Live timer consent, unchanged deadline, updates, denied/expiry, stale permission/receipt and cleanup passed",
);
