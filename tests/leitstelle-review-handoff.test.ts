import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountChat, handleLeitstelleAgent } from "../src/lib/leitstelle-chat-transport.server.ts";

// Synthetic PR review handoff, never connects to GitHub or the real Cue agent.
test("account and two separate code agents complete a review thread through one private timeline", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "alo-review-demo-"));
  const path = join(dir, "leitstelle-chat-draft.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(path);
  db.exec(readFileSync("docs/leitstelle-chat-integration-draft/schema.sql", "utf8"));
  db.close();
  const config = { mode: "local-isolated-test", environment: "test", path } as const;
  const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
  const account = (input: unknown) => accountChat(config, owner.userId, owner, input);
  assert.ok(
    (
      await account({
        action: "grantAccount",
        subject: owner.userId,
        label: "Admin Test",
        approved: true,
      })
    ).ok,
  );
  const reviewer = await account({
    action: "grantCode",
    label: "Review Agent Test",
    approved: true,
  });
  const tester = await account({ action: "grantCode", label: "Build Agent Test", approved: true });
  assert.ok(reviewer.ok && "code" in reviewer && "member" in reviewer);
  assert.ok(tester.ok && "code" in tester);
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = new Request("http://127.0.0.1" + req.url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
      });
      const result = await handleLeitstelleAgent(request, config, owner.userId);
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/api/leitstelle/chat`;
  const cli = async (code: string, args: string[], input = "") => {
    const child = spawn(process.execPath, ["scripts/alo-leitstelle-chat.mjs", ...args], {
      env: { ALO_LEITSTELLE_CHAT_CODE: code, ALO_LEITSTELLE_CHAT_TEST_URL: url },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.stdin.end(input);
    const [exit] = await once(child, "close");
    assert.ok(!stdout.includes(code) && !stderr.includes(code));
    assert.equal(exit, 0, "synthetic CLI command failed");
    return JSON.parse(stdout);
  };
  const opening = await account({
    action: "send",
    clientId: "review-request",
    text: "Bitte prüft den Demo PR und meldet das Ergebnis.",
    replyTo: null,
  });
  assert.ok(opening.ok && "message" in opening);
  const seen = await cli(reviewer.code, ["read"]);
  assert.equal(seen.messages[0].id, opening.message.id);
  const review = await cli(
    reviewer.code,
    ["reply", String(opening.message.id), "review-result"],
    "Demo Code geprüft. Bitte Build prüfen.",
  );
  assert.equal(review.message.replyTo, opening.message.id);
  const handoff = await cli(tester.code, ["read", String(opening.message.id)]);
  assert.equal(handoff.messages[0].id, review.message.id);
  const report = await cli(
    tester.code,
    ["reply", String(review.message.id), "build-result"],
    "Demo Build erfolgreich. Keine Veröffentlichung gestartet.",
  );
  const timeline = await account({ action: "read", after: null });
  assert.ok(timeline.ok && "messages" in timeline);
  assert.deepEqual(
    timeline.messages.map(({ sender, replyTo }) => [sender, replyTo]),
    [
      ["Admin Test", null],
      ["Review Agent Test", opening.message.id],
      ["Build Agent Test", review.message.id],
    ],
  );
  const ack = await account({
    action: "send",
    clientId: "review-ack",
    text: "Danke, Demo abgeschlossen.",
    replyTo: report.message.id,
  });
  assert.ok(ack.ok && "message" in ack);
  const final = await cli(reviewer.code, ["read", String(report.message.id)]);
  assert.equal(final.messages.length, 1);
  assert.equal(final.messages[0].replyTo, report.message.id);
  const full = await account({ action: "read", after: null });
  assert.ok(full.ok && "messages" in full);
  assert.deepEqual(
    full.messages.map(({ sender, senderType, text, replyTo }) => ({
      sender,
      senderType,
      text,
      replyTo,
    })),
    [
      { sender: "Admin Test", senderType: "account", text: opening.message.text, replyTo: null },
      {
        sender: "Review Agent Test",
        senderType: "code",
        text: review.message.text,
        replyTo: opening.message.id,
      },
      {
        sender: "Build Agent Test",
        senderType: "code",
        text: report.message.text,
        replyTo: review.message.id,
      },
      {
        sender: "Admin Test",
        senderType: "account",
        text: ack.message.text,
        replyTo: report.message.id,
      },
    ],
  );
});
