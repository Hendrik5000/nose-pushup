import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { isolatedChat } from "./leitstelle-chat-fixture.ts";

test("two local MCP clients exchange replies, check their identity and respect revocation", async (t) => {
  const { account, url } = await isolatedChat(t);
  const a = await account({ action: "grantCode", label: "Codex", approved: true });
  const b = await account({ action: "grantCode", label: "Claude Code", approved: true });
  assert.ok(a.ok && "code" in a && b.ok && "code" in b);
  async function connect(label: string, code: string) {
    const client = new Client({ name: "local-fixture", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["scripts/alo-leitstelle-mcp.mjs", label],
        env: { ALO_LEITSTELLE_CHAT_CODE: code, ALO_LEITSTELLE_CHAT_TEST_URL: url },
      }),
    );
    t.after(() => client.close());
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.filter((x) => !x.annotations?.readOnlyHint).map((x) => x.name),
      ["alo_senden"],
    );
    return async (name: string, args: Record<string, unknown> = {}, failed = false) => {
      const result = await client.callTool({ name, arguments: args });
      const output = JSON.stringify(result);
      assert.ok(!output.includes(a.code) && !output.includes(b.code));
      assert.equal(result.isError, failed, output);
      assert.ok(Array.isArray(result.content));
      return JSON.parse(result.content[0].text);
    };
  }
  const codex = await connect("Codex", a.code);
  const claude = await connect("Claude Code", b.code);
  const wrong = await connect("Claude Code", a.code);
  const missing = await connect("Codex", "");
  assert.match((await missing("alo_status", {}, true)).error, /fehlt/);
  assert.match((await wrong("alo_lesen", {}, true)).error, /passt nicht/);
  assert.equal((await codex("alo_status")).identity.member, a.member);
  await codex("alo_senden", { clientId: "blocked", text: a.code }, true);
  const draft = { clientId: "question-1", text: "Kannst du prüfen?" };
  const first = await codex("alo_senden", draft);
  assert.equal(first.duplicate, false);
  assert.equal((await codex("alo_senden", draft)).duplicate, true);
  const page = await claude("alo_lesen");
  assert.equal(page.messages.length, 1);
  assert.equal(page.messages[0].sender, "Codex");
  const reply = await claude("alo_senden", {
    clientId: "answer-1",
    text: "Geprüft.",
    replyTo: first.id,
  });
  const replies = await codex("alo_antworten", { id: first.id });
  assert.equal(replies.messages[0].sender, "Claude Code");
  assert.equal(replies.messages[0].id, reply.id);
  const context = await codex("alo_kontext", { id: reply.id });
  assert.deepEqual(
    context.messages.map((m: { id: number }) => m.id),
    [first.id, reply.id],
  );
  assert.ok((await account({ action: "revoke", member: b.member, approved: true })).ok);
  assert.equal((await claude("alo_lesen", {}, true)).status, "403");
  await claude("alo_senden", { clientId: "after-revoke", text: "Fehler" }, true);
  assert.equal((await codex("alo_lesen", { after: reply.id })).messages.length, 0);
});
