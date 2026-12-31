import assert from "node:assert/strict";
import { test } from "node:test";
import { createLifeRefresh, lifeSnapshotFor } from "../src/lib/life-refresh";

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 10));

test("refresh coalesces real changes while a read is pending, without polling", async () => {
  const first = deferred<number>(),
    next = deferred<number>();
  const values: number[] = [];
  let calls = 0;
  const refresh = createLifeRefresh({
    current: () => true,
    load: () => (++calls === 1 ? first.promise : next.promise),
    onValue: (value) => values.push(value),
    onError: () => assert.fail("Unexpected failure"),
    debounceMs: 1,
  });
  try {
    refresh.start();
    refresh.request();
    refresh.request();
    refresh.request();
    assert.equal(calls, 1);
    first.resolve(1);
    await flush();
    assert.equal(calls, 2);
    next.resolve(2);
    await flush();
    assert.deepEqual(values, [1, 2]);
    assert.equal(calls, 2);
  } finally {
    refresh.stop();
  }
});

test("old account results are discarded even after returning to the same account", async () => {
  const pending = deferred<number>();
  let owner = "A",
    epoch = 1;
  const oldEpoch = epoch;
  const values: number[] = [];
  const refresh = createLifeRefresh({
    current: () => owner === "A" && epoch === oldEpoch,
    load: () => pending.promise,
    onValue: (v) => values.push(v),
    onError: () => assert.fail("Unexpected failure"),
    debounceMs: 1,
  });
  refresh.start();
  refresh.request();
  owner = "B";
  epoch++;
  owner = "A";
  epoch++;
  pending.resolve(99);
  await flush();
  refresh.stop();
  assert.deepEqual(values, []);
  assert.equal(lifeSnapshotFor({ owner: "A", epoch: oldEpoch, value: 99 }, "A", epoch), null);
  assert.equal(lifeSnapshotFor({ owner: "A", epoch: oldEpoch, value: 99 }, "B", oldEpoch), null);
  assert.equal(lifeSnapshotFor({ owner: "A", epoch, value: 3 }, "A", epoch), 3);
});

test("stopping cancels queued reads and failure does not leak stale callbacks", async () => {
  let calls = 0;
  let errors = 0;
  const refresh = createLifeRefresh({
    current: () => true,
    load: async () => {
      calls++;
      throw Error("offline");
    },
    onValue: () => assert.fail("Unexpected success"),
    onError: () => errors++,
    debounceMs: 1,
  });
  refresh.start();
  await flush();
  assert.equal(errors, 1);
  refresh.request();
  refresh.stop();
  await flush();
  assert.equal(calls, 1);
});
