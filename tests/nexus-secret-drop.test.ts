import assert from "node:assert/strict";
import test from "node:test";
import {
  asSecretDropClient,
  createSecretDrop,
  listSecretDrops,
  parseSecretDrops,
  validSecretDropTime,
} from "../src/lib/nexus-secret-drop.ts";
const owner = "00000000-0000-4000-8000-000000000001",
  peer = "00000000-0000-4000-8000-000000000002";
const id = "00000000-0000-4000-8000-000000000021";
const row = {
  id,
  senderId: peer,
  opensAt: "2026-12-31T12:00:00Z",
  createdAt: "2026-12-30T12:00:00Z",
  released: false,
  body: null,
};
test("secret drop parser rejects early content, unknown senders and duplicate IDs", () => {
  assert.deepEqual(parseSecretDrops([row], owner, peer), [row]);
  assert.equal(parseSecretDrops([{ ...row, body: "too early" }], owner, peer), null);
  assert.equal(parseSecretDrops([{ ...row, senderId: "other" }], owner, peer), null);
  assert.equal(parseSecretDrops([row, row], owner, peer), null);
  assert.deepEqual(parseSecretDrops([{ ...row, released: true, body: "visible" }], owner, peer), [
    { ...row, released: true, body: "visible" },
  ]);
  assert.equal(validSecretDropTime(60000, 0), true);
  assert.equal(validSecretDropTime(600, 0), false);
});
test("secret drop RPCs never accept responses after an account or conversation switch and preserve retry identity", async () => {
  let current = true;
  const calls: unknown[] = [];
  const client = asSecretDropClient({
    rpc: async (name: string, args: unknown) => {
      calls.push([name, args]);
      return { data: name.includes("list") ? [row] : true, error: null };
    },
  });
  const draft = { id, body: "Private test note", opensAt: row.opensAt };
  assert.equal(await createSecretDrop(client, owner, "dm", draft, () => current), true);
  assert.equal(await createSecretDrop(client, owner, "dm", draft, () => current), true);
  assert.deepEqual(calls[0], calls[1]);
  const stale = asSecretDropClient({
    rpc: async () => {
      current = false;
      return { data: [row], error: null };
    },
  });
  assert.equal(await listSecretDrops(stale, owner, peer, "dm", () => current), null);
});
