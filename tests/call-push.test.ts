import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { startCallWithBestEffortPush, validateCallStartInput } from "../src/lib/calls/call-push";
import type { StartCallResult } from "../src/lib/calls/calls-client";

const FROM = "11111111-1111-4111-8111-111111111111";
const TO = "22222222-2222-4222-8222-222222222222";
const CALL = "33333333-3333-4333-8333-333333333333";
const input = validateCallStartInput({ calleeId: TO, kind: "audio" });

test("only successful new authenticated call sends one short-lived call payload to its callee", async () => {
  const events: unknown[] = [];
  const result = await startCallWithBestEffortPush(input, {
    start: async (...args) => {
      events.push(args);
      return { ok: true, callId: CALL };
    },
    notify: async (...args) => {
      events.push(args);
    },
  });
  assert.deepEqual(result, { ok: true, callId: CALL });
  assert.deepEqual(events[0], [TO, "audio", null]);
  assert.deepEqual(events[1], [
    TO,
    {
      title: "Eingehender Sprachanruf",
      body: "Öffne Alo, um den Anruf anzunehmen.",
      kind: "alo-incoming-call",
      ownerId: TO,
      callId: CALL,
      tag: `alo-call-${CALL}`,
      url: "/postfach",
    },
  ]);
  for (const s of ["callee_busy", "already_in_call", "not_friends"] as const) {
    const failure: StartCallResult = { ok: false, status: s, message: "Test" };
    assert.deepEqual(
      await startCallWithBestEffortPush(input, {
        start: async () => failure,
        notify: async () => assert.fail("no push"),
      }),
      failure,
    );
  }
  assert.throws(() => validateCallStartInput({ calleeId: "other", kind: "audio" }));
  assert.throws(() => validateCallStartInput({ calleeId: TO, kind: "surprise" }));
  assert.throws(() =>
    validateCallStartInput({ calleeId: TO, kind: "audio", conversationId: "bad" }),
  );
});

test("failed push delivery never causes the existing ringing call to fail or start twice", async () => {
  let starts = 0;
  const result = await startCallWithBestEffortPush(input, {
    start: async () => {
      starts++;
      return { ok: true, callId: CALL };
    },
    notify: async () => {
      throw new Error("push offline");
    },
  });
  assert.deepEqual(result, { ok: true, callId: CALL });
  assert.equal(starts, 1);
});

function worker(enabled = false) {
  const listeners = new Map<string, (event: unknown) => void>();
  const shown: unknown[] = [];
  const messages: unknown[] = [];
  const opens: string[] = [];
  const source = {
    id: "new-tab",
    url: "https://alo.example/postfach",
    postMessage: (data: unknown) => messages.push(JSON.parse(JSON.stringify(data))),
  };
  const ctx = {
    URL,
    Response,
    self: {
      location: { origin: "https://alo.example" },
      addEventListener: (name: string, handler: (event: unknown) => void) =>
        listeners.set(name, handler),
      registration: {
        showNotification: async (...args: unknown[]) => {
          shown.push(JSON.parse(JSON.stringify(args)));
        },
      },
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => {
        opens.push(url);
        return source;
      },
    },
  };
  const sourceCode = readFileSync("public/sw.js", "utf8");
  vm.runInNewContext(
    enabled
      ? sourceCode.replace(
          "const NEXUS_CALLS_ENABLED = false;",
          "const NEXUS_CALLS_ENABLED = true;",
        )
      : sourceCode,
    ctx,
  );
  const data = {
    kind: "alo-incoming-call",
    ownerId: TO,
    callId: CALL,
    tag: `alo-call-${CALL}`,
    title: "Test",
  };
  async function fire(name: string, event: Record<string, unknown>) {
    const pending: Promise<unknown>[] = [];
    listeners.get(name)!({ ...event, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  }
  return { source, shown, messages, opens, data, fire };
}

test("server push exposes call actions; closed-app accept waits for the exact newly opened authenticated client", async () => {
  const f = worker(true);
  await f.fire("push", { data: { json: () => f.data } });
  const shown = f.shown[0] as [string, { actions: { action: string }[]; data: unknown }];
  assert.deepEqual(
    shown[1].actions.map((a) => a.action),
    ["accept", "decline"],
  );
  await f.fire("notificationclick", {
    action: "accept",
    notification: { data: shown[1].data, tag: f.data.tag, close: () => {} },
  });
  assert.deepEqual(f.opens, ["/postfach"]);
  assert.deepEqual(f.messages, []);
  await f.fire("message", {
    source: { ...f.source, id: "wrong-tab" },
    data: { type: "alo-call-action-ready", ownerId: TO },
  });
  assert.deepEqual(f.messages, []);
  await f.fire("message", {
    source: f.source,
    data: { type: "alo-call-action-ready", ownerId: TO },
  });
  assert.deepEqual(f.messages, [
    { type: "alo-call-notification-action", ownerId: TO, callId: CALL, action: "accept" },
  ]);
  await f.fire("message", {
    source: f.source,
    data: { type: "alo-call-action-ready", ownerId: TO },
  });
  assert.equal(f.messages.length, 1);
});

test("wrong account cannot retrieve a pending accept; malformed call push is ignored", async () => {
  const f = worker(true);
  await f.fire("push", { data: { json: () => ({ ...f.data, ownerId: "bad" }) } });
  assert.deepEqual(f.shown, []);
  await f.fire("notificationclick", {
    action: "accept",
    notification: { data: f.data, tag: f.data.tag, close: () => {} },
  });
  await f.fire("message", {
    source: f.source,
    data: { type: "alo-call-action-ready", ownerId: FROM },
  });
  await f.fire("message", {
    source: f.source,
    data: { type: "alo-call-action-ready", ownerId: TO },
  });
  assert.deepEqual(f.messages, []);
});

test("locked worker ignores valid call pushes and old actions, not ordinary Alo push", async () => {
  const f = worker();
  await f.fire("push", { data: { json: () => f.data } });
  assert.deepEqual(f.shown, []);
  await f.fire("notificationclick", {
    action: "accept",
    notification: { data: f.data, tag: f.data.tag, close: () => {} },
  });
  await f.fire("message", {
    source: f.source,
    data: { type: "alo-call-action-ready", ownerId: TO },
  });
  assert.deepEqual(f.messages, []);
  assert.deepEqual(f.opens, []);
  await f.fire("push", {
    data: { json: () => ({ title: "Test", body: "Neue Nachricht", url: "/chat" }) },
  });
  assert.equal(f.shown.length, 1);
});
