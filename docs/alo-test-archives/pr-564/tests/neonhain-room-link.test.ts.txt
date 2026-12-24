import assert from "node:assert/strict";
import { test } from "node:test";
import { createNeonhainRoomApi, NeonhainRoomUnavailable } from "../src/lib/neonhain-room-api";
import { linkNeonhainRoom } from "../src/lib/neonhain-room-link";
import type { NeonhainPose } from "../src/lib/neonhain-room-protocol";

const id = "e1797c9a-3ca4-4c3b-a525-14c519db7c67";
const pose: NeonhainPose = { x: 4, z: 7, heading: 0.1, mode: "car", sequence: 20 };
const flush = () => new Promise<void>((ok) => setImmediate(ok));

function harness() {
  let listener: ((e: MessageEvent) => void) | null = null;
  let next: (() => void) | null = null;
  let posted: unknown[] = [];
  let frame = {
    postMessage: (data: unknown) => {
      posted.push(data);
    },
  } as WindowProxy;
  const host = {
    addEventListener(_type: string, handler: (e: MessageEvent) => void) {
      listener = handler;
    },
    removeEventListener() {
      listener = null;
    },
    setTimeout(task: () => void) {
      next = task;
      return 1;
    },
    clearTimeout() {
      next = null;
    },
  } as unknown as Window;
  return {
    host,
    frame: () => frame,
    posted: () => posted,
    switchFrame() {
      posted = [];
      frame = {
        postMessage: (data: unknown) => {
          posted.push(data);
        },
      } as WindowProxy;
    },
    emit(source: WindowProxy, origin: string, p: NeonhainPose) {
      listener?.({ source, origin, data: { type: "neonhain:pose:v1", pose: p } } as MessageEvent);
    },
    async step() {
      const task = next;
      assert.ok(task);
      next = null;
      task();
      await flush();
    },
    listening: () => !!listener,
    scheduled: () => !!next,
  };
}

test("Alo parent normalizes invite codes and does not start on invalid or closed results", async () => {
  const calls: unknown[] = [];
  const api = createNeonhainRoomApi(async (op) => {
    calls.push(op);
    if (op.action === "create") return { id, slot: 1, code: "ABCD2345" };
    if (op.action === "join" && op.code === "ABCD2345") return { id, slot: 2 };
    return null;
  });
  assert.equal((await api.create()).code, "ABCD2345");
  assert.deepEqual(await api.join(" abcd-2345 "), { id, slot: 2 });
  await assert.rejects(api.join("bad"));
  assert.equal(calls.length, 2);
  await assert.rejects(api.sync(id), NeonhainRoomUnavailable);
});

test("only the current game frame sends poses; reload preserves the wire sequence; no credentials reach it", async () => {
  const h = harness();
  const updates: Array<NeonhainPose | undefined> = [];
  const api = createNeonhainRoomApi(async (op) => {
    if (op.action === "sync") updates.push(op.pose);
    return { peers: [{ ...pose, slot: 2 }], version: updates.length };
  });
  const stop = linkNeonhainRoom({
    api,
    host: h.host,
    room: id,
    frame: h.frame,
    onSnapshot() {},
    onState() {},
  });
  await flush();
  const firstFrame = h.frame();
  h.emit({} as WindowProxy, "null", pose);
  h.emit(firstFrame, "https://example.test", pose);
  await h.step();
  assert.deepEqual(updates, [undefined, undefined]);
  h.emit(firstFrame, "null", pose);
  await h.step();
  h.emit(firstFrame, "null", { ...pose, sequence: 19, x: -40 });
  await h.step();
  assert.deepEqual(updates.slice(2), [{ ...pose, sequence: 0 }, undefined]);
  h.switchFrame();
  h.emit(firstFrame, "null", { ...pose, sequence: 99 });
  h.emit(h.frame(), "null", { ...pose, sequence: 0, x: 30 });
  await h.step();
  assert.deepEqual(updates.at(-1), { ...pose, sequence: 1, x: 30 });
  assert.deepEqual(Object.keys(h.posted().at(-1) as object), ["type", "active", "snapshot"]);
  assert.ok(!JSON.stringify(h.posted()).includes(id));
  stop();
  assert.equal(h.listening(), false);
  assert.equal(h.scheduled(), false);
});

test("losing access clears the stage and aborts subsequent sync", async () => {
  const h = harness();
  let active = true;
  const states: string[] = [];
  const api = createNeonhainRoomApi(async () => (active ? { peers: [], version: 1 } : null));
  linkNeonhainRoom({
    api,
    host: h.host,
    room: id,
    frame: h.frame,
    onSnapshot() {},
    onState(s) {
      states.push(s);
    },
  });
  await flush();
  active = false;
  await h.step();
  assert.deepEqual(states, ["online", "closed"]);
  assert.deepEqual(h.posted().at(-1), {
    type: "neonhain:peers:v1",
    active: false,
    snapshot: { peers: [], version: 0 },
  });
  assert.equal(h.scheduled(), false);
});
