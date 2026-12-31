import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createNeonhainRoomApi,
  NeonhainRoomUnavailable,
  type NeonhainRoom,
  type NeonhainRoomRequest,
} from "../src/lib/neonhain-room-api";
import { linkNeonhainRoom } from "../src/lib/neonhain-room-link";
import { neonhainPreviewAllowed } from "../src/lib/neonhain-room-preview";
import { readFramePose, type NeonhainPose } from "../src/lib/neonhain-room-protocol";

const owner = "e1797c9a-3ca4-4c3b-a525-14c519db7c67";
const room: NeonhainRoom = {
  id: "00000000-0000-4000-8000-000000000001",
  lease: "00000000-0000-4000-8000-000000000002",
  slot: 1,
  code: "ABCD2345",
};
const pose: NeonhainPose = { x: 4, z: 7, heading: 0.1, mode: "car", sequence: 20 };
const flush = () => new Promise<void>((ok) => setImmediate(ok));

function harness() {
  let listener: ((e: MessageEvent) => void) | null = null;
  let next: (() => void) | null = null;
  let delay = 0;
  const posted: unknown[] = [];
  let epoch = 0;
  const frame = {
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
    setTimeout(task: () => void, ms: number) {
      next = task;
      delay = ms;
      return 1;
    },
    clearTimeout() {
      next = null;
    },
  } as unknown as Window;
  return {
    host,
    frame: () => frame,
    frameEpoch: () => epoch,
    posted,
    reload() {
      epoch++;
    },
    channel: () => (posted.at(-1) as { channel?: string } | undefined)?.channel ?? "",
    emit(source: WindowProxy, origin: string, p: NeonhainPose, channel?: string) {
      listener?.({
        source,
        origin,
        data: {
          type: "neonhain:pose:v1",
          channel: channel ?? (posted.at(-1) as { channel?: string } | undefined)?.channel,
          pose: p,
        },
      } as MessageEvent);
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
    delay: () => delay,
  };
}

test("actual resolved production backend and production build are never staging-enabled", () => {
  const clean = { url: "http://localhost:54321", projectId: "isolated" };
  assert.equal(neonhainPreviewAllowed(clean, clean.url, "true", false), true);
  assert.equal(neonhainPreviewAllowed(clean, clean.url, "true", true), false);
  assert.equal(neonhainPreviewAllowed(clean, clean.url, "false", false), false);
  assert.equal(neonhainPreviewAllowed(clean, "http://localhost:54322", "true", false), false);
  const remote = {
    projectId: "abcdefghijklmnopqrst",
    url: "https://abcdefghijklmnopqrst.supabase.co",
  };
  assert.equal(neonhainPreviewAllowed(remote, remote.url, "true", false), true);
  assert.equal(neonhainPreviewAllowed({ url: remote.url }, remote.url, "true", false), false);
  assert.equal(
    neonhainPreviewAllowed(
      { ...remote, projectId: "bcdefghijklmnopqrstu" },
      remote.url,
      "true",
      false,
    ),
    false,
  );
  assert.equal(
    neonhainPreviewAllowed(
      { ...remote, url: "https://alias.invalid" },
      "https://alias.invalid",
      "true",
      false,
    ),
    false,
  );
  assert.equal(
    neonhainPreviewAllowed({ url: "http://localhost:54321/?x=1" }, clean.url, "true", false),
    false,
  );
  for (const projectId of [
    "dbnlybjlswuvxrccgqah",
    "brbysefwzeokuelybkro",
    "mujuqmcxhdjwgoeaphpe",
  ]) {
    const url = `https://${projectId}.supabase.co`;
    assert.equal(neonhainPreviewAllowed({ url, projectId }, url, "true", false), false);
    assert.equal(neonhainPreviewAllowed({ ...clean, projectId }, clean.url, "true", false), false);
  }
});

test("room calls carry owner and lease, stale owners cannot send or accept results", async () => {
  let active = true;
  const calls: unknown[] = [];
  let resolve!: (value: unknown) => void;
  const api = createNeonhainRoomApi(
    (op) => {
      calls.push(op);
      return new Promise((ok) => {
        resolve = ok;
      });
    },
    owner,
    () => active,
  );
  const pending = api.sync(room, pose);
  assert.deepEqual(calls, [
    { action: "sync", room: room.id, lease: room.lease, expected_owner: owner, pose },
  ]);
  active = false;
  resolve({ peers: [], version: 1 });
  await assert.rejects(pending, NeonhainRoomUnavailable);
  await assert.rejects(() => api.create(), NeonhainRoomUnavailable);
  assert.equal(calls.length, 1);
});

test("room transport rejects other frames, handles reload and clears on logout", async () => {
  const h = harness();
  let active = true;
  let fail = false;
  let throttled = false;
  const calls: Parameters<NeonhainRoomRequest>[0][] = [];
  const states: string[] = [];
  const api = createNeonhainRoomApi(
    async (op) => {
      calls.push(op);
      if (fail) throw new Error("offline");
      if (throttled) return { retry_after_ms: 750 };
      return { peers: [{ ...pose, slot: 2 }], version: calls.length };
    },
    owner,
    () => active,
  );
  const stop = linkNeonhainRoom({
    room,
    api,
    frame: h.frame,
    frameEpoch: h.frameEpoch,
    current: () => active,
    onSnapshot() {},
    onState: (state) => states.push(state),
    host: h.host,
  });
  await flush();
  assert.equal(states.at(-1), "online");
  assert.equal(h.listening(), true);
  h.emit({} as WindowProxy, "null", pose);
  h.emit(h.frame(), "https://wrong.invalid", pose);
  await h.step();
  assert.equal((calls.at(-1) as { pose?: unknown }).pose, undefined);
  h.emit(h.frame(), "null", pose);
  await h.step();
  assert.equal((calls.at(-1) as { pose: NeonhainPose }).pose.sequence, 0);
  const beforeReload = h.channel();
  h.reload();
  h.emit(h.frame(), "null", { ...pose, sequence: 999, x: 99 }, beforeReload);
  await h.step();
  assert.equal((calls.at(-1) as { pose?: unknown }).pose, undefined);
  assert.notEqual(h.channel(), beforeReload);
  h.emit(h.frame(), "null", { ...pose, sequence: 999, x: 99 }, beforeReload);
  h.emit(h.frame(), "null", { ...pose, sequence: 0, x: 5 });
  await h.step();
  assert.equal((calls.at(-1) as { pose: NeonhainPose }).pose.x, 5);
  assert.equal((calls.at(-1) as { pose: NeonhainPose }).pose.sequence, 1);

  throttled = true;
  const beforeRetry = h.posted.length;
  await h.step();
  assert.equal(states.at(-1), "retrying");
  assert.equal(h.delay(), 750);
  assert.equal(h.listening(), true);
  assert.equal(h.posted.length, beforeRetry);
  throttled = false;
  await h.step();
  assert.equal(states.at(-1), "online");

  fail = true;
  await h.step();
  assert.equal(states.at(-1), "retrying");
  assert.deepEqual(h.posted.at(-1), {
    type: "neonhain:peers:v1",
    channel: h.channel(),
    active: false,
    snapshot: { peers: [], version: 0 },
  });
  fail = false;
  await h.step();
  assert.equal(states.at(-1), "online");
  assert.ok(h.posted.every((message) => !JSON.stringify(message).includes(room.lease)));
  assert.ok(h.posted.every((message) => !JSON.stringify(message).includes(owner)));
  active = false;
  const before = calls.length;
  await h.step();
  assert.equal(calls.length, before);
  assert.equal(h.listening(), false);
  assert.equal(h.scheduled(), false);
  assert.equal(states.at(-1), "closed");
  stop();

  assert.equal(
    readFramePose(
      {
        source: h.frame(),
        origin: "null",
        data: { type: "neonhain:pose:v1", channel: h.channel(), pose: { ...pose, x: NaN } },
      } as MessageEvent,
      h.frame(),
      h.channel(),
    ),
    null,
  );
});
