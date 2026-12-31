import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const channel = "00000000-0000-4000-8000-000000000001";
const freshChannel = "00000000-0000-4000-8000-000000000002";

test("actual Neonhain frame validates, interpolates, expires and clears remote actors", async () => {
  const html = await readFile(
    new URL("../private-game-preview/neonhain-city-drive.html", import.meta.url),
    "utf8",
  );
  const start = html.indexOf("function makeNeonhainPeerVisuals() {");
  const end = html.indexOf("const roomVisual = makeNeonhainPeerVisuals();", start);
  assert.ok(start >= 0 && end > start);
  // Only the pure helper from the actual checked-in native game, not a second implementation.
  const create = new Function(
    html.slice(start, end) + "\nreturn makeNeonhainPeerVisuals();",
  ) as () => {
    accept: (message: unknown, now: number) => boolean;
    step: (
      now: number,
      dt: number,
      local: unknown,
    ) => { channel: string; pose: { heading: number; sequence: number } } | null;
    peers: Map<number, { x: number; heading: number }>;
    isActive: () => boolean;
  };
  const room = create();
  const local = { x: 10, z: 11, heading: 0, mode: "car" };
  const peer = { x: 20, z: 25, heading: 3.1, mode: "foot", sequence: 1, slot: 2 };
  const snapshot = (version: number, peers: unknown[], source = channel, active = true) => ({
    type: "neonhain:peers:v1",
    channel: source,
    active,
    snapshot: { version, peers },
  });

  assert.equal(room.isActive(), false);
  assert.equal(room.step(0, 0.05, local), null);
  assert.equal(room.accept(snapshot(1, [peer]), 0), true);
  assert.equal(room.step(0, 0.05, local)?.channel, channel);
  assert.equal(room.step(10, 0.05, local), null);
  assert.equal(
    room.accept(snapshot(2, [{ ...peer, x: 22, heading: -3.1, sequence: 2 }]), 100),
    true,
  );
  room.step(100, 0.05, local);
  assert.ok(room.peers.get(2)!.x > 20 && room.peers.get(2)!.x < 22);
  assert.ok(Math.abs(room.peers.get(2)!.heading) > 3);
  assert.equal(room.accept(snapshot(1, [peer]), 110), false);
  assert.equal(room.accept(snapshot(3, [{ ...peer, slot: 5 }]), 120), false);
  assert.equal(room.accept(snapshot(3, [peer, peer]), 130), false);
  assert.equal(room.accept(snapshot(3, [{ ...peer, lease: "not allowed" }]), 140), false);
  assert.equal(room.accept(snapshot(3, [{ ...peer, x: 99, sequence: 3 }]), 200), true);
  room.step(200, 0.05, local);
  assert.equal(room.peers.get(2)!.x, 99);
  assert.equal(room.accept(snapshot(3, [{ ...peer, x: 99, sequence: 3 }]), 7900), true);
  room.step(8200, 0.05, local);
  assert.equal(room.peers.size, 0);
  assert.equal(room.accept(snapshot(3, [{ ...peer, x: 99, sequence: 3 }]), 8300), true);
  assert.equal(room.peers.size, 0);
  assert.equal(room.accept(snapshot(4, []), 8400), true);
  assert.equal(room.accept(snapshot(5, [{ ...peer, sequence: 4 }]), 8500), true);
  assert.equal(room.peers.size, 1);
  assert.equal(room.accept(snapshot(1, [peer], freshChannel), 8501), true);
  assert.equal(room.accept(snapshot(0, [], channel, false), 8502), false);
  assert.equal(room.peers.size, 1);
  assert.equal(room.accept(snapshot(0, [], freshChannel, false), 8503), true);
  assert.equal(room.isActive(), false);
  assert.equal(room.peers.size, 0);
  assert.equal(room.step(8600, 0.05, local), null);
  assert.equal(room.accept(snapshot(1, [], freshChannel), 8601), true);
  const wrapped = room.step(8601, 0.05, { ...local, heading: (-17 * Math.PI) / 2 });
  assert.ok(wrapped && Math.abs(wrapped.pose.heading) <= Math.PI);
});
