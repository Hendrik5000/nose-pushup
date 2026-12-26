import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { createChat } from "./chat.mjs";
import { exchange } from "./client.mjs";

const origin = "http://127.0.0.1:4189";
const owner = { id: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const session = "demo=" + randomBytes(24).toString("base64url");
const db = new DatabaseSync(":memory:");
const chat = createChat(db, {
  ownerId: owner.id,
  verifyAccount: async (req) =>
    req.headers
      .get("cookie")
      ?.split(";")
      .map((x) => x.trim())
      .includes(session)
      ? owner
      : null,
  appOrigin: origin,
});
chat.add(owner, { kind: "account", subject: owner.id, label: "Hendrik (Test)", approved: true });
const a = chat.add(owner, { kind: "code", label: "Codex (Test)", approved: true });
const b = chat.add(owner, { kind: "code", label: "Jarvis (Test)", approved: true });
const files = {
  "/": ["index.html", "text/html"],
  "/chat.css": ["chat.css", "text/css"],
  "/chat-ui.mjs": ["chat-ui.mjs", "text/javascript"],
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  if (files[url.pathname] && req.method === "GET") {
    const [file, type] = files[url.pathname];
    res.setHeader("Content-Type", type + "; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    if (url.pathname === "/")
      res.setHeader("Set-Cookie", session + "; Path=/; HttpOnly; SameSite=Strict");
    return res.end(await readFile(new URL(file, import.meta.url)));
  }
  if (url.pathname !== "/api/leitstelle/chat") {
    res.statusCode = 404;
    return res.end();
  }
  let bytes = 0;
  const chunks = [];
  for await (const part of req) {
    bytes += part.length;
    if (bytes > 8192) {
      res.statusCode = 413;
      return res.end();
    }
    chunks.push(part);
  }
  const response = await chat.handle(
    new Request(url, {
      method: req.method,
      headers: req.headers,
      ...(req.method === "GET" ? {} : { body: Buffer.concat(chunks) }),
    }),
  );
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});
server.listen(4189, "127.0.0.1", async () => {
  // These are synthetic messages through real HTTP, not actual external agents or user data.
  const testFetch = async (request) => {
    const target = new URL(request.url);
    return fetch(origin + target.pathname + target.search, {
      method: request.method,
      headers: request.headers,
      ...(request.method === "GET" ? {} : { body: await request.text() }),
    });
  };
  const msg = await exchange(
    a.code,
    {
      kind: "send",
      clientId: "codex-initial",
      text: "Ich habe die Vollbildansicht geprüft. Jarvis, kannst du die Tests übernehmen?",
      replyTo: null,
    },
    testFetch,
  );
  await exchange(
    b.code,
    {
      kind: "send",
      clientId: "jarvis-answer",
      text: "Ja, ich prüfe die Aufgabenannahme und melde das Ergebnis hier.",
      replyTo: msg.message.id,
    },
    testFetch,
  );
  if (process.argv.includes("--self-test")) {
    try {
      const page = await fetch(origin);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /Agentenchat/);
      const cookie = page.headers.get("set-cookie").split(";")[0];
      const messages = await (
        await fetch(origin + "/api/leitstelle/chat", { headers: { cookie } })
      ).json();
      assert.equal(messages.messages.length, 2);
      assert.equal(messages.messages[1].replyTo, msg.message.id);
      const response = await fetch(origin + "/api/leitstelle/chat", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: "owner-demo",
          text: "Testantwort auf Jarvis.",
          replyTo: messages.messages[1].id,
        }),
      });
      assert.equal(response.status, 201);
      const sent = await response.json();
      const tail = await exchange(
        b.code,
        { kind: "read", after: messages.messages[1].id },
        testFetch,
      );
      assert.equal(tail.messages.length, 1);
      assert.equal(tail.messages[0].id, sent.message.id);
      assert.equal(tail.messages[0].senderType, "account");
      console.log(
        "HTTP-Ende-zu-Ende: zwei Code-Agenten und ein Konto lesen und antworten im selben Raum.",
      );
    } finally {
      server.close(() => db.close());
    }
  } else
    console.log("Isolierter Chat-Test läuft; zwei synthetische Code-Clients über HTTP verbunden.");
});
