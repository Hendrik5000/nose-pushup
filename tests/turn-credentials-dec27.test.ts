import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { relayConfig, canIssueRelay, makeRelay } from "../src/lib/calls/turn-credentials.server.ts";
import { validatedRelay, withRelay } from "../src/lib/calls/turn-browser.ts";
const secret = "synthetic-only-no-real-turn-key-123456";
const env = {
  ALO_TURN_SHARED_SECRET: secret,
  ALO_TURN_URLS:
    "turn:relay.example.test:3478?transport=udp,turns:relay.example.test:443?transport=tcp",
};
const now = Date.parse("2026-12-27T20:00:00Z");
const call = {
  id: "call",
  caller_id: "caller",
  callee_id: "callee",
  status: "accepted",
  answered_at: new Date(now - 30000).toISOString(),
};
test("only recently accepted call participants get credentials", () => {
  assert(canIssueRelay(call, "caller", "call", now));
  assert(canIssueRelay(call, "callee", "call", now));
  for (const row of [
    null,
    { ...call, status: "ringing" },
    { ...call, status: "ended" },
    { ...call, answered_at: new Date(now - 120001).toISOString() },
    { ...call, answered_at: "invalid" },
  ])
    assert(!canIssueRelay(row, "caller", "call", now));
  assert(!canIssueRelay(call, "outsider", "call", now));
  assert(!canIssueRelay(call, "caller", "wrong", now));
});
test("no credentials if missing secret, bad URL or path", async () => {
  assert.equal(relayConfig({}), null);
  assert.equal(relayConfig({ ...env, ALO_TURN_SHARED_SECRET: "short" }), null);
  assert.equal(relayConfig({ ...env, ALO_TURN_URLS: "https://bad" }), null);
  assert.deepEqual(await makeRelay({}, now, "0123456789abcdef"), []);
});
test("coturn REST HMAC and short lifetime, no master secret or user ID", async () => {
  const a = await makeRelay(env, now, "0123456789abcdef");
  assert.equal(a.length, 1);
  assert.equal(a[0].username.split(":")[0], String(now / 1000 + 1800));
  assert.equal(a[0].credential, createHmac("sha1", secret).update(a[0].username).digest("base64"));
  assert(!JSON.stringify(a).includes(secret));
  assert.deepEqual(validatedRelay(a), a);
});
test("relay merge preserves direct candidates and malformed/denied requests fall back", async () => {
  const base = [{ urls: ["stun:stun.example.test"] }];
  const a = await makeRelay(env, now, "0123456789abcdef");
  assert.deepEqual(await withRelay(base, async () => a), [...base, ...a]);
  assert.deepEqual(await withRelay(base, async () => [{ ...a[0], urls: ["https://bad"] }]), base);
  assert.deepEqual(
    await withRelay(base, async () => {
      throw new Error("offline");
    }),
    base,
  );
});

import {
  freeTurnixPlan,
  parseTurnixRelay,
  turnixRelay,
} from "../src/lib/calls/turnix-turn.server.ts";
const free = {
  current_plan: "FREE",
  is_overage_available: false,
  current_period_usage_gb: 1,
  limit_before_avarage_gb: 10,
};
const txEnv = { ALO_TURNIX_ENABLED: "true", ALO_TURNIX_API_TOKEN: "synthetic-turnix-token-only" };
const txRow = {
  urls: ["turn:eu-west.turnix.io:3478?transport=udp", "turns:eu-west.turnix.io:443?transport=tcp"],
  username: "11111111-1111-4111-8111-111111111111",
  credential: "c".repeat(32),
};
test("Turnix uses exact FREE no-overage status and refuses depleted/unknown plans", async () => {
  assert(freeTurnixPlan(free));
  for (const bad of [
    { ...free, current_plan: "PRO" },
    { ...free, is_overage_available: true },
    { ...free, current_period_usage_gb: 10 },
    { ...free, limit_before_avarage_gb: undefined },
  ])
    assert(!freeTurnixPlan(bad));
  let count = 0;
  const out = await turnixRelay(txEnv, "a".repeat(64), now, async () => {
    count++;
    return Response.json({ ...free, current_plan: "PRO" });
  });
  assert.deepEqual(out, []);
  assert.equal(count, 1);
});
test("Turnix issues bounded credentials only after free quota check, no extra labels", async () => {
  const calls: string[] = [];
  const response = {
    iceServers: [{ urls: ["stun:stun.turnix.io:3478"] }, txRow],
    expiresAt: new Date(now + 1800000).toISOString(),
  };
  assert.deepEqual(parseTurnixRelay(response, now), [txRow]);
  assert.deepEqual(
    parseTurnixRelay({ ...response, expiresAt: new Date(now - 1).toISOString() }, now),
    [],
  );
  const fetcher: typeof fetch = async (input, init) => {
    const u = String(input);
    calls.push(u);
    assert.equal(init?.redirect, "manual");
    if (u.endsWith("/usage/current")) return Response.json(free);
    assert.deepEqual(JSON.parse(String(init?.body)), { ttl: 1800 });
    return Response.json(response);
  };
  assert.deepEqual(await turnixRelay(txEnv, "b".repeat(64), now, fetcher), [txRow]);
  assert.equal(calls.length, 2);
});
