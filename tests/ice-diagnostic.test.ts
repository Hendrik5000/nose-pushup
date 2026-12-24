import assert from "node:assert/strict";
import test from "node:test";
import {
  candidateType,
  checkIcePaths,
  type IceDiagnosticPeer,
} from "../src/lib/calls/ice-diagnostic";

function fakePeer() {
  let closed = 0;
  let channels = 0;
  const peer: IceDiagnosticPeer = {
    iceGatheringState: "new",
    onicecandidate: null,
    onicegatheringstatechange: null,
    createDataChannel: () => {
      channels++;
    },
    createOffer: async () => ({ type: "offer", sdp: "synthetic" }),
    setLocalDescription: async () => {},
    close: () => {
      closed++;
    },
  };
  return { peer, closed: () => closed, channels: () => channels };
}

test("ICE check captures only candidate categories and closes immediately on completion", async () => {
  const f = fakePeer();
  const promised = checkIcePaths(
    {
      VITE_TURN_URLS: "turn:test.invalid",
      VITE_TURN_USERNAME: "synthetic",
      VITE_TURN_CREDENTIAL: "synthetic",
    },
    () => f.peer,
  );
  f.peer.onicecandidate?.({
    candidate: { type: "host", candidate: "candidate:1 typ host synthetic-address" },
  });
  f.peer.onicecandidate?.({ candidate: { candidate: "candidate:2 typ srflx synthetic-address" } });
  f.peer.onicecandidate?.({
    candidate: { type: "relay", candidate: "candidate:3 typ relay synthetic-address" },
  });
  f.peer.onicecandidate?.({ candidate: null });
  const result = await promised;
  assert.deepEqual(result, {
    status: "complete",
    turnConfigured: true,
    found: { host: true, srflx: true, prflx: false, relay: true },
  });
  assert.equal(f.closed(), 1);
  assert.equal(f.channels(), 1);
  assert.doesNotMatch(JSON.stringify(result), /synthetic-address|credential|username/);
  assert.equal(candidateType({ candidate: "unknown" }), null);
});

test("timeout, construction failure, and cancellation are honest and cleanup runs", async () => {
  const f = fakePeer();
  const r = await checkIcePaths({}, () => f.peer, undefined, 5);
  assert.equal(r.status, "timeout");
  assert.equal(r.turnConfigured, false);
  assert.equal(r.found.relay, false);
  assert.equal(f.closed(), 1);
  assert.equal(
    (
      await checkIcePaths({}, () => {
        throw new Error("unavailable");
      })
    ).status,
    "failed",
  );
  const u = fakePeer(),
    a = new AbortController();
  const pending = checkIcePaths({}, () => u.peer, a.signal);
  a.abort();
  assert.equal((await pending).status, "cancelled");
  assert.equal(u.closed(), 1);
});
