import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleAudioPacketFlow } from "../src/lib/calls/audio-packet-check.ts";

const report = (...values: unknown[]) => ({
  forEach: (callback: (v: unknown) => void) => values.forEach(callback),
});
const noWait = async () => {};

test("distinguishes actual audio RTP counters from video, remote reports, addresses and other statistics", async () => {
  const before = report(
    { id: "a", kind: "audio", type: "inbound-rtp", packetsReceived: 10, ip: "temporary" },
    { id: "b", kind: "audio", type: "outbound-rtp", packetsSent: 4 },
    { id: "v", kind: "video", type: "inbound-rtp", packetsReceived: 4 },
  );
  const after = report(
    { id: "a", kind: "audio", type: "inbound-rtp", packetsReceived: 11 },
    { id: "b", kind: "audio", type: "outbound-rtp", packetsSent: 4 },
    { id: "v", kind: "video", type: "inbound-rtp", packetsReceived: 100 },
  );
  let i = 0;
  const result = await sampleAudioPacketFlow(
    async () => (i++ ? after : before),
    () => true,
    noWait,
  );
  assert.deepEqual(result, { inbound: "moving", outbound: "quiet" });
  assert.deepEqual(Object.keys(result), ["inbound", "outbound"]);
});

test("missing, reset and replacement counters are unknown rather than no audio", async () => {
  let i = 0;
  const result = await sampleAudioPacketFlow(
    async () =>
      i++
        ? report(
            { id: "new", kind: "audio", type: "inbound-rtp", packetsReceived: 5 },
            { id: "b", kind: "audio", type: "outbound-rtp", packetsSent: 1 },
          )
        : report(
            { id: "old", kind: "audio", type: "inbound-rtp", packetsReceived: 7 },
            { id: "b", kind: "audio", type: "outbound-rtp", packetsSent: 10 },
          ),
    () => true,
    noWait,
  );
  assert.deepEqual(result, { inbound: "unknown", outbound: "unknown" });
});

test("late result after call closes, rejected stats and timeout all fail closed", async () => {
  let live = true;
  const result = await sampleAudioPacketFlow(
    async () => report(),
    () => live,
    async () => {
      live = false;
    },
  );
  assert.deepEqual(result, { inbound: "unknown", outbound: "unknown" });
  assert.deepEqual(
    await sampleAudioPacketFlow(
      async () => {
        throw Error("unavailable");
      },
      () => true,
      noWait,
    ),
    result,
  );
  assert.deepEqual(
    await sampleAudioPacketFlow(
      () => new Promise(() => {}),
      () => true,
      noWait,
      10,
    ),
    result,
  );
});

test("call check and retry are explicit and existing output stays unmuted", () => {
  const shell = readFileSync("src/components/calls/ActiveCallOverlay.tsx", "utf8");
  const session = readFileSync("src/lib/calls/call-session.ts", "utf8");
  assert.match(shell, /onClick=\{\(\) => void checkAudio\(\)\}/);
  assert.match(shell, /hörbarer Ton wird dadurch nicht\s+bestätigt/);
  assert.match(shell, /Wiedergabe erneut starten/);
  assert.match(shell, /max-h-\[42dvh\] shrink-0 overflow-y-auto/);
  assert.match(shell, /ticket !== checkTicket.current/);
  assert.match(session, /this.peer === peer && this.state.phase === "connected"/);
  assert.equal((shell.match(/call.session.checkAudioPackets\(\)/g) ?? []).length, 1);
});

test("browser only fetches signaling rows from the other participant within the current call", () => {
  const source = readFileSync("src/lib/calls/supabase-calls.ts", "utf8");
  const provider = readFileSync("src/components/calls/CallProvider.tsx", "utf8");
  assert.match(
    source,
    /\.eq\("call_id", callId\)\s*\.gt\("id", afterId\)\s*\.neq\("sender_id", myUserId\)/,
  );
  assert.match(provider, /createSupabaseCallTransport\(userId\)/);
});
