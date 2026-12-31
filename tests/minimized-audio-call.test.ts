import test from "node:test";
import assert from "node:assert/strict";
import {
  canMinimizeAudioCall,
  minimizedAudioCallSummary,
  minimizedCallItem,
} from "../src/lib/calls/minimized-audio-call";
test("only connected audio with browser-accepted playback may minimize", () => {
  assert.equal(canMinimizeAudioCall("audio", "connected", "playing", true), true);
  assert.equal(canMinimizeAudioCall("video", "connected", "playing", true), false);
  assert.equal(canMinimizeAudioCall("audio", "connected", "playing", false), false);
  for (const phase of ["ringing", "connecting", "ended", "failed"] as const)
    assert.equal(canMinimizeAudioCall("audio", phase, "playing", true), false);
  for (const playback of ["waiting", "starting", "blocked", "failed"] as const)
    assert.equal(canMinimizeAudioCall("audio", "connected", playback, true), false);
});
test("minimized indicator reports the actual connected session and microphone, never names or imaginary clocks", () => {
  const now = 10000;
  const active = { phase: "connected" as const, startedAt: 4000, muted: false, localStream: {} };
  assert.deepEqual(minimizedAudioCallSummary(true, "audio", active, now), {
    startedAt: 4000,
    microphoneActive: true,
  });
  assert.deepEqual(minimizedAudioCallSummary(true, "audio", { ...active, muted: true }, now), {
    startedAt: 4000,
    microphoneActive: false,
  });
  assert.deepEqual(
    minimizedAudioCallSummary(
      true,
      "audio",
      { ...active, localStream: null, startedAt: 20000 },
      now,
    ),
    { startedAt: null, microphoneActive: false },
  );
  assert.equal(minimizedAudioCallSummary(false, "audio", active, now), null);
  assert.equal(minimizedAudioCallSummary(true, "video", active, now), null);
  assert.equal(minimizedAudioCallSummary(true, "audio", null, now), null);
  assert.equal(minimizedAudioCallSummary(true, "audio", { ...active, phase: "ended" }, now), null);
});

test("the Island opens the actual call rather than navigating to a guessed chat", () => {
  const active = { phase: "connected" as const, startedAt: 4000, muted: false, localStream: {} };
  const item = minimizedCallItem(minimizedAudioCallSummary(true, "audio", active, 10000));
  assert.deepEqual(item, {
    id: "nexus-active-call",
    kind: "call",
    label: "Nexus-Anruf",
    detail: "Mikrofon aktiv",
    clock: { at: 4000, down: false },
    go: { activeCall: true },
  });
  assert.equal(minimizedCallItem(null), null);
  assert.equal(minimizedCallItem({ startedAt: null, microphoneActive: false })?.clock, undefined);
});

test("playback must be accepted before compact controls; a changed stream requires restoration again", async () => {
  const { createRemotePlaybackController } = await import("../src/lib/calls/remote-playback");
  type Playback = "waiting" | "starting" | "playing" | "blocked" | "failed";
  let status: Playback = "waiting";
  let pauses = 0,
    resolvePlay: () => void = () => {};
  const output = {
    srcObject: null as MediaProvider | null,
    muted: false,
    play: () =>
      new Promise<void>((resolve) => {
        resolvePlay = resolve;
      }),
    pause: () => {
      pauses++;
    },
  };
  const controller = createRemotePlaybackController((value) => {
    status = value;
  });
  const stream = { id: "synthetic-audio" } as unknown as MediaProvider;
  controller.connect(output, stream);
  assert.equal(canMinimizeAudioCall("audio", "connected", status, true), false);
  resolvePlay();
  await Promise.resolve();
  assert.equal(canMinimizeAudioCall("audio", "connected", status, true), true);
  assert.equal(pauses, 0);
  assert.equal(output.srcObject, stream);
  minimizedCallItem(
    minimizedAudioCallSummary(
      true,
      "audio",
      { phase: "connected", startedAt: 4000, muted: false, localStream: {} },
      10000,
    ),
  );
  assert.equal(pauses, 0);
  assert.equal(output.srcObject, stream);
  controller.connect(output, { id: "new-track" } as unknown as MediaProvider);
  assert.equal(canMinimizeAudioCall("audio", "connected", status, true), false);
  assert.equal(pauses, 1);
  controller.disconnect();
});
