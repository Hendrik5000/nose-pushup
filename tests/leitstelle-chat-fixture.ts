import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountChat, handleLeitstelleAgent } from "../src/lib/leitstelle-chat-transport.server.ts";

const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
export async function isolatedChat(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "alo-cli-http-"));
  const path = join(dir, "leitstelle-chat-draft.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(path);
  db.exec(readFileSync("docs/leitstelle-chat-integration-draft/schema.sql", "utf8"));
  db.close();
  const config = { mode: "local-isolated-test", environment: "test", path };
  const account = (input: unknown) => accountChat(config, owner.userId, owner, input);
  assert.ok(
    (
      await account({
        action: "grantAccount",
        subject: owner.userId,
        label: "Hendrik Test",
        approved: true,
      })
    ).ok,
  );
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const input = new Request("http://127.0.0.1" + req.url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
      });
      const result = await handleLeitstelleAgent(input, config, owner.userId);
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
  const url = "http://127.0.0.1:" + address.port + "/api/leitstelle/chat";
  return { account, url };
}
