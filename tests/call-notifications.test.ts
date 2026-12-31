import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {
  incomingCallNotificationOptions,
  parseCallNotificationAction,
  showIncomingCallNotification,
} from "../src/lib/calls/call-notifications";

const OWNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const CALL = "33333333-3333-4333-8333-333333333333";

test("incoming notification has actual accept and decline actions without media or account authority", () => {
  const descriptor = incomingCallNotificationOptions(
    {
      callId: CALL,
      callerId: OTHER,
      callerName: "Test",
      callerAvatarUrl: null,
      kind: "video",
      conversationId: null,
      createdAt: "",
    },
    OWNER,
  )!;
  assert.equal(descriptor.title, "Eingehender Videoanruf");
  assert.deepEqual(
    descriptor.options.actions.map((a) => a.action),
    ["accept", "decline"],
  );
  assert.deepEqual(descriptor.options.data, {
    kind: "alo-incoming-call",
    ownerId: OWNER,
    callId: CALL,
    url: "/postfach",
  });
  assert.equal(
    parseCallNotificationAction({
      type: "alo-call-notification-action",
      ownerId: OWNER,
      callId: CALL,
      action: "accept",
    })?.action,
    "accept",
  );
  for (const bad of [
    null,
    {},
    { type: "alo-call-notification-action", ownerId: OWNER, callId: "bad", action: "accept" },
    { type: "alo-call-notification-action", ownerId: OWNER, callId: CALL, action: "unknown" },
  ]) {
    assert.equal(parseCallNotificationAction(bad), null);
  }
});

function workerFixture(windowAvailable: boolean, enabled = false) {
  const listeners = new Map<string, (event: unknown) => void>();
  const messages: unknown[] = [];
  const opened: string[] = [];
  let focused = 0;
  let closed = 0;
  const client = {
    url: "https://alo.example/postfach",
    focus: async () => {
      focused++;
    },
    postMessage: (data: unknown) => messages.push(JSON.parse(JSON.stringify(data))),
  };
  const ctx = {
    URL,
    Response,
    self: {
      location: { origin: "https://alo.example" },
      addEventListener: (name: string, handler: (event: unknown) => void) =>
        listeners.set(name, handler),
      registration: { showNotification: async () => undefined },
    },
    clients: {
      matchAll: async () => (windowAvailable ? [client] : []),
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
  };
  const source = readFileSync("public/sw.js", "utf8");
  vm.runInNewContext(
    enabled
      ? source.replace("const NEXUS_CALLS_ENABLED = false;", "const NEXUS_CALLS_ENABLED = true;")
      : source,
    ctx,
  );
  async function click(action: string, data: unknown, tag = `alo-call-${CALL}`) {
    const promises: Promise<unknown>[] = [];
    listeners.get("notificationclick")!({
      action,
      notification: {
        data,
        tag,
        close: () => {
          closed++;
        },
      },
      waitUntil: (p: Promise<unknown>) => promises.push(p),
    });
    await Promise.all(promises);
  }
  return { click, messages, opened, focused: () => focused, closed: () => closed };
}

test("service worker delivers a verified click only to one controlled Alo window", async () => {
  const f = workerFixture(true, true);
  await f.click("accept", {
    kind: "alo-incoming-call",
    ownerId: OWNER,
    callId: CALL,
    url: "https://unrelated.example",
  });
  assert.equal(f.closed(), 1);
  assert.equal(f.focused(), 1);
  assert.deepEqual(f.messages, [
    { type: "alo-call-notification-action", ownerId: OWNER, callId: CALL, action: "accept" },
  ]);
  assert.deepEqual(f.opened, []);
  await f.click("decline", { kind: "alo-incoming-call", ownerId: OWNER, callId: CALL });
  assert.equal((f.messages[1] as { action: string }).action, "decline");
});

test("closed windows and malformed or nonaction clicks reopen inbox without accepting", async () => {
  const f = workerFixture(false, true);
  await f.click("accept", { kind: "alo-incoming-call", ownerId: OWNER, callId: CALL });
  assert.deepEqual(f.opened, ["/postfach"]);
  assert.deepEqual(f.messages, []);
  const g = workerFixture(true, true);
  await g.click("accept", { kind: "alo-incoming-call", ownerId: OWNER, callId: CALL }, "wrong-tag");
  await g.click("", { kind: "alo-incoming-call", ownerId: OWNER, callId: CALL });
  assert.deepEqual(g.opened, ["/postfach", "/postfach"]);
  assert.deepEqual(g.messages, []);
});

test("locked runtime closes old call alerts without focusing or reopening Alo", async () => {
  const f = workerFixture(true);
  await f.click("accept", { kind: "alo-incoming-call", ownerId: OWNER, callId: CALL });
  await f.click("decline", { kind: "alo-incoming-call", ownerId: OWNER, callId: CALL });
  assert.equal(f.closed(), 2);
  assert.equal(f.focused(), 0);
  assert.deepEqual(f.messages, []);
  assert.deepEqual(f.opened, []);
  assert.equal(
    await showIncomingCallNotification(
      {
        callId: CALL,
        callerId: OTHER,
        callerName: "Test",
        callerAvatarUrl: null,
        kind: "audio",
        conversationId: null,
        createdAt: "",
      },
      OWNER,
    ),
    false,
  );
});
