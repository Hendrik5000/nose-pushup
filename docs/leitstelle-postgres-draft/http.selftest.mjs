import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { withPostgresChat } from "./adapter.ts";
import {
  accountChatWith,
  handleLeitstelleAgentWith,
} from "../../src/lib/leitstelle-chat-transport.server.ts";
const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const config = {
  mode: "postgres-isolated-test",
  environment: "test",
  databaseIdentity: "alo-leitstelle-isolated-synthetic",
};

test("trusted account transport and two independent code processes share isolated PostgreSQL", async () => {
  const db = new PGlite();
  let server;
  try {
    await db.exec(
      "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;",
    );
    await db.exec(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
    const connection = {
      transaction: (work) =>
        db.transaction(async (tx) => {
          await tx.exec("SET LOCAL ROLE leitstelle_chat_test_backend");
          return work(tx);
        }),
    };
    const run = (work) => withPostgresChat(config, connection, owner.userId, work, () => 1000);
    const account = (input) => accountChatWith(run, owner, input);
    assert.equal(
      (await accountChatWith(run, { ...owner, isAnonymous: true }, { action: "read", after: null }))
        .status,
      403,
    );
    assert.ok(
      (
        await account({
          action: "grantAccount",
          subject: owner.userId,
          label: "Test account",
          approved: true,
        })
      ).ok,
    );
    const a = await account({ action: "grantCode", label: "Code A", approved: true });
    const b = await account({ action: "grantCode", label: "Code B", approved: true });
    assert.ok(a.ok && b.ok);
    const first = await account({
      action: "send",
      clientId: "account-first",
      text: "Hallo",
      replyTo: null,
    });
    assert.ok(first.ok);
    server = createServer(async (req, res) => {
      try {
        const chunks = [];
        let size = 0;
        for await (const c of req) {
          size += c.length;
          if (size > 8192) {
            res.writeHead(413).end();
            return;
          }
          chunks.push(c);
        }
        const request = new Request("http://127.0.0.1" + req.url, {
          method: req.method,
          headers: req.headers,
          ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
        });
        const result = await handleLeitstelleAgentWith(request, run);
        res.writeHead(result.status, Object.fromEntries(result.headers));
        res.end(Buffer.from(await result.arrayBuffer()));
      } catch {
        res.writeHead(500).end();
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/api/leitstelle/chat`;
    async function cli(code, args, input = "") {
      const child = spawn(process.execPath, ["scripts/alo-leitstelle-chat.mjs", ...args], {
        env: {
          PATH: process.env.PATH ?? "",
          ALO_LEITSTELLE_CHAT_CODE: code,
          ALO_LEITSTELLE_CHAT_TEST_URL: url,
        },
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "",
        stderr = "";
      child.stdout.on("data", (x) => (stdout += x));
      child.stderr.on("data", (x) => (stderr += x));
      child.stdin.end(input);
      const [exit] = await once(child, "close");
      assert.ok(!stdout.includes(code) && !stderr.includes(code));
      return { exit, stdout, stderr };
    }
    const [ra, rb] = await Promise.all([cli(a.code, ["read"]), cli(b.code, ["read"])]);
    assert.equal(ra.exit, 0);
    assert.equal(rb.exit, 0);
    assert.equal(JSON.parse(ra.stdout).messages[0].id, first.message.id);
    assert.equal(JSON.parse(rb.stdout).messages[0].id, first.message.id);
    const aReplyArgs = ["reply", String(first.message.id), "a-reply"];
    const aReply = await cli(a.code, aReplyArgs, "Empfangen");
    assert.equal(aReply.exit, 0, aReply.stderr);
    const aMessage = JSON.parse(aReply.stdout).message;
    const bReply = await cli(b.code, ["reply", String(aMessage.id), "b-reply"], "Bestätigt");
    assert.equal(bReply.exit, 0, bReply.stderr);
    assert.equal(JSON.parse((await cli(a.code, aReplyArgs, "Empfangen")).stdout).duplicate, true);
    const timeline = await account({ action: "read", after: null });
    assert.deepEqual(
      timeline.messages.map((m) => [m.sender, m.replyTo]),
      [
        ["Test account", null],
        ["Code A", first.message.id],
        ["Code B", aMessage.id],
      ],
    );
    assert.ok((await account({ action: "revoke", member: a.member, approved: true })).ok);
    assert.equal((await cli(a.code, ["read"])).exit, 1);
    assert.equal((await cli(b.code, ["read"])).exit, 0);
    // Same exact HTTP validation rejects cross-origin requests, repeated cursor and overflow.
    const denied = await fetch(url, {
      headers: { Authorization: `Bearer ${b.code}`, Origin: "https://example.invalid" },
    });
    assert.equal(denied.status, 403);
    const headers = { Authorization: `Bearer ${b.code}` };
    assert.equal((await fetch(url + "?after=9007199254740992", { headers })).status, 400);
    assert.equal((await fetch(url + "?after=1&after=2", { headers })).status, 400);
    const boundary = await fetch(url + "?after=9007199254740991", { headers });
    assert.equal(boundary.status, 200);
    assert.equal((await boundary.json()).cursor, Number.MAX_SAFE_INTEGER);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.close();
  }
});
