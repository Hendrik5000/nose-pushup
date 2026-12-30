import assert from "node:assert/strict";
import { test } from "node:test";
import { keepScreenAwake } from "../src/lib/screen-awake.ts";

class Page extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";
  show(visible: boolean) {
    this.visibilityState = visible ? "visible" : "hidden";
    this.dispatchEvent(new Event("visibilitychange"));
  }
}
class Lock extends EventTarget {
  released = false;
  releases = 0;
  async release() {
    this.releases++;
    this.released = true;
    this.dispatchEvent(new Event("release"));
  }
}
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test("an externally released lock no longer claims the screen is awake", async () => {
  const page = new Page();
  const states: boolean[] = [];
  const locks: Lock[] = [];
  const stop = keepScreenAwake(
    page,
    async () => {
      const lock = new Lock();
      locks.push(lock);
      return lock;
    },
    (awake) => states.push(awake),
  );
  await settle();
  assert.equal(states.at(-1), true);
  await locks[0].release();
  assert.equal(states.at(-1), false);
  page.show(false);
  page.show(true);
  await settle();
  assert.equal(states.at(-1), true);
  assert.equal(locks.length, 2);
  stop();
  await settle();
  assert.equal(locks[1].releases, 1);
  assert.equal(states.at(-1), false);
});

test("visible events never duplicate an active or pending lock", async () => {
  const page = new Page();
  const lock = new Lock();
  let resolve!: (value: Lock) => void;
  const pending = new Promise<Lock>((done) => {
    resolve = done;
  });
  let requests = 0;
  const states: boolean[] = [];
  const stop = keepScreenAwake(
    page,
    () => {
      requests++;
      return pending;
    },
    (awake) => states.push(awake),
  );
  page.show(true);
  page.show(true);
  assert.equal(requests, 1);
  resolve(lock);
  await settle();
  page.show(true);
  assert.equal(requests, 1);
  assert.equal(states.at(-1), true);
  page.show(false);
  await settle();
  assert.equal(states.at(-1), false);
  assert.equal(lock.releases, 1);
  stop();
  assert.equal(lock.releases, 1);
});

test("a request finishing after stop or hidden state is released and never reports awake", async () => {
  for (const hide of [false, true]) {
    const page = new Page();
    const lock = new Lock();
    let resolve!: (value: Lock) => void;
    const pending = new Promise<Lock>((done) => {
      resolve = done;
    });
    const states: boolean[] = [];
    const stop = keepScreenAwake(
      page,
      () => pending,
      (awake) => states.push(awake),
    );
    if (hide) page.show(false);
    else stop();
    resolve(lock);
    await settle();
    assert.equal(lock.releases, 1);
    assert.ok(!states.includes(true));
    if (hide) stop();
  }
});

test("a denied request reports not awake, without retrying until a visible event", async () => {
  const page = new Page();
  const states: boolean[] = [];
  let requests = 0;
  const stop = keepScreenAwake(
    page,
    async () => {
      requests++;
      throw new Error("battery saver");
    },
    (awake) => states.push(awake),
  );
  await settle();
  assert.equal(requests, 1);
  assert.equal(states.at(-1), false);
  stop();
});
