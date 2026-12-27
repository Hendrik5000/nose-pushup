import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createRemotePlaybackController,
  type RemotePlaybackState,
} from "../src/lib/calls/remote-playback.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

test("blocked autoplay explicitly reports state, then a direct user retry starts the same output", async () => {
  const states: RemotePlaybackState[] = [];
  let calls = 0;
  const element = {
    srcObject: null as MediaProvider | null,
    muted: true,
    pause() {},
    play() {
      calls++;
      return calls === 1 ? Promise.reject({ name: "NotAllowedError" }) : Promise.resolve();
    },
  };
  const controller = createRemotePlaybackController((state) => states.push(state));
  const stream = {} as MediaProvider;
  controller.connect(element, stream);
  await flush();
  assert.equal(states.at(-1), "blocked");
  assert.equal(element.srcObject, stream);
  controller.retry();
  assert.equal(calls, 2);
  await flush();
  assert.equal(states.at(-1), "playing");
  assert.equal(element.muted, false);
});

test("late playback outcomes cannot resurface old media after replacement or hangup", async () => {
  const states: RemotePlaybackState[] = [];
  let failOld!: (reason: unknown) => void;
  let paused = 0;
  const old = {
    srcObject: null as MediaProvider | null,
    muted: false,
    pause() {
      paused++;
    },
    play: () =>
      new Promise<void>((_, reject) => {
        failOld = reject;
      }),
  };
  const next = {
    srcObject: null as MediaProvider | null,
    muted: false,
    pause() {
      paused++;
    },
    play: () => Promise.resolve(),
  };
  const controller = createRemotePlaybackController((state) => states.push(state));
  controller.connect(old, {} as MediaProvider);
  controller.connect(next, {} as MediaProvider);
  await flush();
  failOld({ name: "NotAllowedError" });
  await flush();
  assert.equal(states.at(-1), "playing");
  assert.equal(old.srcObject, null);
  controller.disconnect();
  assert.equal(next.srcObject, null);
  assert.equal(paused, 2);
  const prior = states.length;
  controller.retry();
  assert.equal(states.length, prior);
});

test("one unmuted output per call type and direct retry are wired to the overlay", () => {
  const overlay = readFileSync("src/components/calls/ActiveCallOverlay.tsx", "utf8");
  const provider = readFileSync("src/components/calls/CallProvider.tsx", "utf8");
  assert.match(overlay, /video \? remoteVideoRef.current : remoteAudioRef.current/);
  assert.match(overlay, /<audio ref=\{remoteAudioRef\} autoPlay/);
  assert.match(overlay, /onClick=\{\(\) => playback.retry\(\)\}/);
  assert.match(overlay, /Ton aktivieren/);
  assert.match(overlay, /return \(\) => playback.disconnect\(\)/);
  assert.match(provider, /createRemoteStream: \(tracks\) => new MediaStream/);
});
