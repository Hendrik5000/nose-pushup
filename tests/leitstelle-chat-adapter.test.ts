import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  withIsolatedChat,
  type IsolatedChatConfig,
} from "../src/lib/leitstelle-chat-adapter.server.ts";

const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
test("disabled by default, production denied even with explicit config, no missing DB created", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "alo-adapter-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "leitstelle-chat-draft.sqlite");
  const config: IsolatedChatConfig = { mode: "local-isolated-test", environment: "test", path };
  const action = async () => {
    throw Error("must not run");
  };
  assert.deepEqual(await withIsolatedChat({ ...config, mode: undefined }, owner.userId, action), {
    ok: false,
    status: 503,
  });
  assert.deepEqual(
    await withIsolatedChat({ ...config, environment: "production" }, owner.userId, action),
    { ok: false, status: 503 },
  );
  assert.deepEqual(await withIsolatedChat(config, owner.userId, action), {
    ok: false,
    status: 503,
  });
  assert.equal(existsSync(path), false);
  new DatabaseSync(path).close();
  assert.deepEqual(await withIsolatedChat(config, owner.userId, action), {
    ok: false,
    status: 503,
  });
});
test("preprovisioned isolated database shares account and code replies across reopened connections", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "alo-adapter-"));
  const path = join(dir, "leitstelle-chat-draft.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(path);
  db.exec(readFileSync("docs/leitstelle-chat-integration-draft/schema.sql", "utf8"));
  db.close();
  const config: IsolatedChatConfig = { mode: "local-isolated-test", environment: "test", path };
  const account = await withIsolatedChat(config, owner.userId, (s) =>
    s.grantAccount(owner, owner.userId, "Hendrik Test", true),
  );
  assert.ok(account.ok);
  const agent = await withIsolatedChat(config, owner.userId, (s) =>
    s.grantCode(owner, "Codex Test", true),
  );
  if (!agent.ok) throw Error("grant");
  const sent = await withIsolatedChat(config, owner.userId, (s) =>
    s.accountSend(owner, { clientId: "first-msg", text: "Bitte prüfen", replyTo: null }),
  );
  if (!sent.ok) throw Error("send");
  const answer = await withIsolatedChat(config, owner.userId, (s) =>
    s.agentSend(agent.code, { clientId: "reply-msg", text: "Geprüft", replyTo: sent.message.id }),
  );
  assert.ok(answer.ok);
  const history = await withIsolatedChat(config, owner.userId, (s) => s.accountRead(owner, null));
  if (!history.ok) throw Error("read");
  assert.deepEqual(
    history.messages.map((m) => [m.senderType, m.replyTo]),
    [
      ["account", null],
      ["code", sent.message.id],
    ],
  );
});
