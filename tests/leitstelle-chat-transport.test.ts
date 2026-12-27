import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  accountChat,
  accountChatWith,
  handleLeitstelleAgent,
  handleLeitstelleAgentWith,
  parseChatAction,
} from "../src/lib/leitstelle-chat-transport.server.ts";
const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const other = { userId: "00000000-0000-4000-8000-000000000002", isAnonymous: false };
test("actual account-bound action parser does not accept a spoofed identity", () => {
  assert.equal(parseChatAction({ action: "read", after: null, userId: owner.userId }), null);
  assert.equal(parseChatAction({ action: "grantCode", label: "Agent", approved: false }), null);
  assert.deepEqual(parseChatAction({ action: "reply", text: "Hallo" }), null);
});
test("machine route and verified account transport share durable history; delegated admin cannot grant", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "alo-chat-transport-"));
  const path = join(dir, "leitstelle-chat-draft.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(path);
  db.exec(readFileSync("docs/leitstelle-chat-integration-draft/schema.sql", "utf8"));
  db.close();
  const config = { mode: "local-isolated-test", environment: "test", path };
  const action = (a: typeof owner, input: unknown) => accountChat(config, owner.userId, a, input);
  assert.deepEqual(
    await action(other, { action: "grantCode", label: "Unbefugt", approved: true }),
    { ok: false, status: 403 },
  );
  assert.deepEqual(
    await action(owner, {
      action: "grantAccount",
      subject: owner.userId,
      label: "Hendrik Test",
      approved: true,
    }).then((x) => (x as { ok: boolean }).ok),
    true,
  );
  const grant = (await action(owner, {
    action: "grantCode",
    label: "Codex Test",
    approved: true,
  })) as { ok: boolean; code: string };
  assert.ok(grant.ok);
  const first = (await action(owner, {
    action: "send",
    clientId: "first-msg",
    text: "Bitte prüfen",
    replyTo: null,
  })) as { ok: boolean; message: { id: number } };
  assert.ok(first.ok);
  const endpoint = "https://alo.invalid/api/leitstelle/chat";
  const request = (body?: object, headers?: Record<string, string>) =>
    new Request(endpoint, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + grant.code,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const denied = await handleLeitstelleAgent(
    request(undefined, { Origin: "https://alo.invalid" }),
    config,
    owner.userId,
  );
  assert.equal(denied.status, 403);
  const sent = await handleLeitstelleAgent(
    request({ clientId: "code-reply", text: "Geprüft", replyTo: first.message.id }),
    config,
    owner.userId,
  );
  assert.equal(sent.status, 201);
  assert.equal(sent.headers.get("Cache-Control"), "private, no-store");
  const history = (await action(owner, { action: "read", after: null })) as {
    ok: boolean;
    messages: { senderType: string; replyTo: number | null }[];
  };
  assert.ok(history.ok);
  assert.deepEqual(
    history.messages.map((m) => [m.senderType, m.replyTo]),
    [
      ["account", null],
      ["code", first.message.id],
    ],
  );
  const forbidden = await handleLeitstelleAgent(
    request(),
    { ...config, environment: "production" },
    owner.userId,
  );
  assert.equal(forbidden.status, 503);
});
test("Alo server function uses verified auth, not client-submitted user identity", () => {
  const source = readFileSync("src/lib/leitstelle-chat.functions.ts", "utf8");
  assert.match(source, /\.middleware\(\[requireSupabaseAuth\]\)/);
  assert.match(
    source,
    /userId:\s*context\.userId,\s*isAnonymous:\s*context\.claims\.is_anonymous\s*!==\s*false/,
  );
  assert.match(source, /ADMIN_ROLE_MANAGER_USER_ID/);
  assert.match(source, /private, no-store/);
});
test("machine endpoint uses the shared store selection and configured owner", () => {
  const source = readFileSync("src/server.ts", "utf8");
  assert.match(source, /pathname === "\/api\/leitstelle\/chat"/);
  assert.match(
    source,
    /handleLeitstelleAgentWith\(\s*request,\s*leitstelleChatRunner\(localIsolatedChatConfig\(\), ADMIN_ROLE_MANAGER_USER_ID\),?\s*\)/,
  );
});
test("native chat visible only inside the protected Leitstelle, plan frame retained", () => {
  const panel = readFileSync("src/components/admin/AloLeitstellePanel.tsx", "utf8");
  const chat = readFileSync("src/components/admin/LeitstelleChatPanel.tsx", "utf8");
  assert.match(panel, /getAdminLeitstelleDocument\(\)/);
  assert.match(panel, /hidden=\{showAgentMail \|\| \(chatAvailable && chatOpen\)\}/);
  assert.match(
    panel,
    /\{chatAvailable && chatOpen && \([\s\S]*?<LeitstelleChatPanel key=\{userId\} ownId=\{userId\} canManage=\{canAccessAgentMail\}/,
  );
  assert.match(chat, /canManage\s*&&\s*memberOpen/);
  assert.match(chat, /role="log"/);
  assert.match(panel, /getLeitstelleChatAvailability\(\)/);
  assert.match(panel, /\{chatAvailable && \(/);
  assert.match(chat, /replyTo:\s*reply\?\.id\s*\?\?\s*null/);
  assert.doesNotMatch(chat, /dangerouslySetInnerHTML/);
});
test("repository code client can reply to a verified account message without website access", async (t) => {
  const { exchange } = await import("../scripts/alo-leitstelle-chat.mjs");
  const dir = mkdtempSync(join(tmpdir(), "alo-chat-cli-"));
  const path = join(dir, "leitstelle-chat-draft.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(path);
  db.exec(readFileSync("docs/leitstelle-chat-integration-draft/schema.sql", "utf8"));
  db.close();
  const config = { mode: "local-isolated-test", environment: "test", path };
  const action = (input: unknown) => accountChat(config, owner.userId, owner, input);
  await action({
    action: "grantAccount",
    subject: owner.userId,
    label: "Hendrik Test",
    approved: true,
  });
  const a = (await action({ action: "grantCode", label: "Agent A", approved: true })) as {
    ok: boolean;
    code: string;
  };
  const b = (await action({ action: "grantCode", label: "Agent B", approved: true })) as {
    ok: boolean;
    code: string;
  };
  assert.ok(a.ok && b.ok);
  const first = (await action({
    action: "send",
    clientId: "owner-first",
    text: "Aufgabe?",
    replyTo: null,
  })) as { ok: boolean; message: { id: number } };
  assert.ok(first.ok);
  const fetcher = (request: Request) => handleLeitstelleAgent(request, config, owner.userId);
  const testEndpoint = "http://127.0.0.1:4189/api/leitstelle/chat";
  const read = await exchange(a.code, { kind: "read" }, fetcher, testEndpoint);
  assert.equal(read.messages[0].id, first.message.id);
  const reply = await exchange(
    a.code,
    {
      kind: "send",
      clientId: "agent-a-first",
      text: "Ich übernehme die Ansicht.",
      replyTo: first.message.id,
    },
    fetcher,
    testEndpoint,
  );
  await exchange(
    b.code,
    {
      kind: "send",
      clientId: "agent-b-first",
      text: "Ich prüfe die Tests.",
      replyTo: reply.message.id,
    },
    fetcher,
    testEndpoint,
  );
  const history = (await action({ action: "read", after: null })) as {
    ok: boolean;
    messages: { senderType: string; replyTo: number | null }[];
  };
  assert.ok(history.ok);
  assert.deepEqual(
    history.messages.map((m) => m.replyTo),
    [null, first.message.id, reply.message.id],
  );
});

test("trusted runner is not invoked for malformed credentials or unauthorized account input", async () => {
  let calls = 0;
  const runner = async () => {
    calls++;
    return { ok: false as const, status: 503 as const };
  };
  const endpoint = "http://127.0.0.1/api/leitstelle/chat";
  const authorization = { Authorization: "Bearer " + "A".repeat(43) };
  assert.equal((await handleLeitstelleAgentWith(new Request(endpoint), runner)).status, 401);
  assert.equal(
    (
      await handleLeitstelleAgentWith(
        new Request(endpoint, { headers: { ...authorization, Origin: "https://example.invalid" } }),
        runner,
      )
    ).status,
    403,
  );
  for (const query of ["?after=9007199254740992", "?after=7&after=8", "?after=2.5", "?after=-1"]) {
    assert.equal(
      (
        await handleLeitstelleAgentWith(
          new Request(endpoint + query, { headers: authorization }),
          runner,
        )
      ).status,
      400,
    );
  }
  assert.equal(
    (
      await accountChatWith(
        runner,
        { ...owner, isAnonymous: true },
        { action: "read", after: null },
      )
    ).status,
    403,
  );
  assert.equal(
    (await accountChatWith(runner, owner, { action: "read", after: null, runner: "external" }))
      .status,
    400,
  );
  assert.equal(calls, 0);
  assert.equal(
    (
      await handleLeitstelleAgentWith(
        new Request(endpoint + "?after=9007199254740991", { headers: authorization }),
        runner,
      )
    ).status,
    503,
  );
  assert.equal(calls, 1);
});
