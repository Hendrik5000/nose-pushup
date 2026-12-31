import assert from "node:assert/strict";
import test from "node:test";
import { nativeMiraWith, parseNativeMira } from "../src/lib/native-mira-transport";
import { checkUserRateLimit } from "../src/lib/mira-rate-limit.server";

const owner = "11111111-2222-4333-8444-555555555555";
const other = "12345678-1234-1234-1234-123456789012";
const session = "abcdefab-1234-1234-1234-123456789012";
const input = { expectedUserId: owner, messages: [{ role: "user", content: "Testfrage" }] };
function req(body: unknown = input, auth = "Bearer a.b.c", method = "POST") {
  return new Request("https://alo.invalid/native/mira", {
    method,
    headers: { authorization: auth, "content-type": "application/json" },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}

test("native Mira accepts text only, strict identity and bounded role-alternating history", () => {
  assert.deepEqual(parseNativeMira(input), input);
  assert.equal(parseNativeMira({ ...input, apiKey: "synthetic" }), null);
  assert.equal(parseNativeMira({ ...input, provider: "custom" }), null);
  assert.equal(
    parseNativeMira({ ...input, messages: [{ role: "assistant", content: "x" }] }),
    null,
  );
  assert.equal(
    parseNativeMira({ ...input, messages: [{ role: "user", content: "x".repeat(6001) }] }),
    null,
  );
  assert.equal(
    parseNativeMira({
      ...input,
      messages: [
        { role: "user", content: "a" },
        { role: "assistant", content: "b" },
        { role: "user", content: "c", attachment: "x" },
      ],
    }),
    null,
  );
});

test("native Mira does not invoke providers before verified identity, input and quota", async () => {
  let runs = 0,
    checks = 0;
  let verified: { userId: string; claims: unknown } | null = {
    userId: owner,
    claims: { sub: owner, is_anonymous: false, session_id: session },
  };
  let denied = false;
  const deps = {
    verify: async () => verified,
    checkRate: () => {
      checks++;
      if (denied) throw Error("private quota error");
    },
    run: async (_input: unknown, id: string, sid: string) => {
      runs++;
      assert.equal(id, owner);
      assert.equal(sid, session);
      return { reply: "synthetic result", model: "gemini-3.1-flash-lite" };
    },
  };
  assert.equal((await nativeMiraWith(req(input, ""), deps)).status, 401);
  assert.equal((await nativeMiraWith(req(input, "Bearer a.b.c", "GET"), deps)).status, 405);
  verified = null;
  assert.equal((await nativeMiraWith(req(), deps)).status, 401);
  verified = { userId: owner, claims: { sub: owner, is_anonymous: true, session_id: session } };
  assert.equal((await nativeMiraWith(req(), deps)).status, 403);
  verified = { userId: owner, claims: { sub: owner, is_anonymous: false, session_id: session } };
  assert.equal((await nativeMiraWith(req({ ...input, expectedUserId: other }), deps)).status, 403);
  assert.equal((await nativeMiraWith(req({ ...input, provider: "custom" }), deps)).status, 400);
  assert.equal(
    (
      await nativeMiraWith(
        req({ ...input, messages: [{ role: "user", content: "x".repeat(40000) }] }),
        deps,
      )
    ).status,
    400,
  );
  assert.equal(runs, 0);
  assert.equal(checks, 0);
  denied = true;
  assert.equal((await nativeMiraWith(req(), deps)).status, 429);
  assert.equal(runs, 0);
  denied = false;
  const response = await nativeMiraWith(req(), deps);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    reply: "synthetic result",
    provider: "google",
    model: "gemini-3.1-flash-lite",
  });
  assert.equal(runs, 1);
  const failure = await nativeMiraWith(req(), {
    ...deps,
    run: async () => {
      throw Error("synthetic-secret-provider-error");
    },
  });
  assert.equal(failure.status, 503);
  assert.ok(!(await failure.text()).includes("synthetic-secret"));
});

test("web and native use one shared process rate bucket with account separation", () => {
  for (let i = 0; i < 20; i++) checkUserRateLimit("synthetic-native-and-web-owner");
  assert.throws(() => checkUserRateLimit("synthetic-native-and-web-owner"));
  assert.doesNotThrow(() => checkUserRateLimit("synthetic-other-owner"));
});
