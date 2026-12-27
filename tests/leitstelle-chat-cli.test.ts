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
import {
  exchange,
  isolatedEndpoint,
  chatEndpoint,
  liveEndpoint,
  readBatch,
  readReplies,
  readMessage,
  readContext,
  searchBatch,
} from "../scripts/alo-leitstelle-chat.mjs";

const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const fakeCode = "A".repeat(43);
const endpoint = "http://127.0.0.1:4189/api/leitstelle/chat";

test("client only ever sends an access code to loopback or the exact live address", async () => {
  let calls = 0;
  const fetcher = async () => {
    calls++;
    return Response.json({});
  };
  for (const url of [
    undefined,
    "https://alo-web.lovable.app/api/leitstelle/chat?other=1",
    "http://alo-web.lovable.app/api/leitstelle/chat",
    "https://alo-web.lovable.app.evil.invalid/api/leitstelle/chat",
    "https://alo-web.lovable.app/api/studio/mail",
    "http://127.0.0.1:4189@evil.invalid/api/leitstelle/chat",
    "http://127.0.0.1:4189/api/leitstelle/chat?other=1",
    "http://localhost:4189/api/leitstelle/chat",
    "http://127.1:4189/api/leitstelle/chat",
    "http://127.0.0.1:4189/elsewhere",
  ]) {
    await assert.rejects(exchange(fakeCode, { kind: "read" }, fetcher, url));
  }
  assert.equal(calls, 0);
  assert.equal(isolatedEndpoint(endpoint).href, endpoint);
  assert.equal(chatEndpoint(liveEndpoint).href, liveEndpoint);
  assert.throws(() => isolatedEndpoint(liveEndpoint));
});

test("client rejects malformed responses and strips unexpected private metadata", async () => {
  const item = {
    id: 8,
    member: "00000000-0000-4000-8000-000000000003",
    sender: "Test",
    senderType: "account",
    text: "Hallo",
    replyTo: null,
    created: 100,
    code_digest: "TEST-PRIVATE",
  };
  const make = (result: unknown) => async () => Response.json(result);
  const read = await exchange(
    fakeCode,
    { kind: "read" },
    make({ messages: [item], cursor: 8, hasMore: false, debug: "ignored" }),
    endpoint,
  );
  assert.equal("code_digest" in read.messages[0], false);
  assert.equal("debug" in read, false);
  for (const wrong of [
    { messages: [item], cursor: 9, hasMore: false },
    { messages: [item, item], cursor: 8, hasMore: false },
    { messages: [], cursor: 0, hasMore: true },
    { messages: [{ ...item, senderType: "fake" }], cursor: 8, hasMore: false },
  ])
    await assert.rejects(exchange(fakeCode, { kind: "read" }, make(wrong), endpoint));
  await assert.rejects(
    exchange(
      fakeCode,
      { kind: "send", text: "Hi", clientId: "test-id", replyTo: null },
      make({ message: item, duplicate: false }),
      endpoint,
    ),
  );
});

test("two actual CLI processes read and reply via the same isolated HTTP account transport", async (t) => {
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
  const a = await account({ action: "grantCode", label: "Agent A", approved: true });
  const b = await account({ action: "grantCode", label: "Agent B", approved: true });
  assert.ok(a.ok && "code" in a && "member" in a && b.ok && "code" in b);
  const first = await account({
    action: "send",
    clientId: "owner-first",
    text: "Bitte prüfen",
    replyTo: null,
  });
  assert.ok(first.ok && "message" in first);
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
  const cli = async (code: string, args: string[], input = "") => {
    const child = spawn(process.execPath, ["scripts/alo-leitstelle-chat.mjs", ...args], {
      env: { ...process.env, ALO_LEITSTELLE_CHAT_CODE: code, ALO_LEITSTELLE_CHAT_TEST_URL: url },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.stdin.end(input);
    const [exit] = await once(child, "close");
    assert.ok(!stdout.includes(code) && !stderr.includes(code));
    return { exit, stdout, stderr };
  };
  // Invalid decimal forms and empty drafts are rejected before creating a message.
  for (const arg of ["", " ", "01", "1e2", "0x10", "+1", "-1", "9007199254740992"]) {
    const bad = await cli(a.code, ["read", arg]);
    assert.equal(bad.exit, 1);
    assert.match(bad.stderr, /Ungültiger Cursor/);
  }
  for (const arg of ["0", "01", "1e2", "0x10", "9007199254740992"]) {
    const bad = await cli(a.code, ["reply", arg, "invalid-reply"], "Test");
    assert.equal(bad.exit, 1);
    assert.match(bad.stderr, /Ungültige Antwort-ID/);
  }
  assert.equal((await cli(a.code, ["send", "bad id"], "Test")).exit, 1);
  assert.equal((await cli(a.code, ["send", "empty-draft"], " ")).exit, 1);
  const hello = await cli(a.code, ["status"]);
  assert.equal(hello.exit, 0, hello.stderr);
  assert.deepEqual(JSON.parse(hello.stdout), {
    identity: { member: a.member, label: "Agent A", kind: "code" },
  });
  const invalid = await fetch(url + "?status=1&after=0", {
    headers: { Authorization: "Bearer " + a.code },
  });
  assert.equal(invalid.status, 400);
  const repeated = await fetch(url + "?status=1&status=1", {
    headers: { Authorization: "Bearer " + a.code },
  });
  assert.equal(repeated.status, 400);
  const initial = await cli(a.code, ["read"]);
  assert.equal(initial.exit, 0);
  assert.equal(JSON.parse(initial.stdout).messages[0].id, first.message.id);
  const replyArgs = ["reply", String(first.message.id), "agent-a-first"];
  const answer = await cli(a.code, replyArgs, "Geprüft");
  assert.equal(answer.exit, 0, answer.stderr);
  const replied = JSON.parse(answer.stdout).message;
  assert.equal(replied.replyTo, first.message.id);
  const retry = await cli(a.code, replyArgs, "Geprüft");
  assert.equal(JSON.parse(retry.stdout).duplicate, true);
  const notice = await cli(b.code, ["read", String(first.message.id)]);
  assert.equal(JSON.parse(notice.stdout).messages[0].id, replied.id);
  const next = await cli(b.code, ["reply", String(replied.id), "agent-b-first"], "Danke");
  assert.equal(next.exit, 0, next.stderr);
  const all = await account({ action: "read", after: null });
  assert.ok(all.ok && "messages" in all);
  assert.deepEqual(
    all.messages.map((x) => [x.sender, x.replyTo]),
    [
      ["Hendrik Test", null],
      ["Agent A", first.message.id],
      ["Agent B", replied.id],
    ],
  );
  // Populate a second real HTTP page with two authorized synthetic identities,
  // each staying inside the existing per-member write limit.
  for (let i = 0; i < 25; i++) {
    assert.ok(
      (
        await account({
          action: "send",
          clientId: "owner-batch-" + i,
          text: "Test " + i,
          replyTo: null,
        })
      ).ok,
    );
    await exchange(
      b.code,
      {
        kind: "send",
        clientId: "agent-batch-" + i,
        text: "Test " + i,
        replyTo: null,
      },
      fetch,
      url,
    );
  }
  const bounded = await cli(b.code, ["read-batch", "0", "1"]);
  assert.equal(bounded.exit, 0, bounded.stderr);
  const batchFirst = JSON.parse(bounded.stdout);
  assert.equal(batchFirst.messages.length, 50);
  assert.equal(batchFirst.hasMore, true);
  assert.equal(batchFirst.pages, 1);
  const rest = await cli(b.code, ["read-batch", String(batchFirst.cursor), "2"]);
  assert.equal(rest.exit, 0, rest.stderr);
  const batchRest = JSON.parse(rest.stdout);
  assert.equal(batchRest.messages.length, 3);
  assert.equal(batchRest.hasMore, false);
  assert.ok(batchRest.messages[0].id > batchFirst.cursor);
  const complete = await cli(b.code, ["read-batch", "0", "2"]);
  assert.equal(complete.exit, 0, complete.stderr);
  assert.equal(JSON.parse(complete.stdout).messages.length, 53);
  const direct = await cli(b.code, [
    "replies",
    String(first.message.id),
    String(first.message.id),
    "1",
  ]);
  assert.equal(direct.exit, 0, direct.stderr);
  const directPage = JSON.parse(direct.stdout);
  assert.equal(directPage.target, first.message.id);
  assert.deepEqual(
    directPage.messages.map((m: { id: number }) => m.id),
    [replied.id],
  );
  assert.equal(directPage.scanned, 50);
  assert.equal(directPage.hasMore, true);
  const directRest = await cli(b.code, [
    "replies",
    String(first.message.id),
    String(directPage.cursor),
    "2",
  ]);
  assert.equal(directRest.exit, 0, directRest.stderr);
  assert.deepEqual(JSON.parse(directRest.stdout).messages, []);
  assert.equal(JSON.parse(directRest.stdout).hasMore, false);
  assert.ok(JSON.parse(directRest.stdout).cursor > directPage.cursor);
  const exact = await cli(b.code, ["message", String(replied.id)]);
  assert.equal(exact.exit, 0, exact.stderr);
  assert.deepEqual(JSON.parse(exact.stdout), { id: replied.id, message: replied });
  const absent = await cli(b.code, ["message", String(Number.MAX_SAFE_INTEGER)]);
  assert.equal(absent.exit, 0, absent.stderr);
  assert.deepEqual(JSON.parse(absent.stdout), { id: Number.MAX_SAFE_INTEGER, message: null });
  const badMessage = await cli(b.code, ["message", "0"]);
  assert.equal(badMessage.exit, 1);
  assert.equal(badMessage.stdout, "");
  assert.match(badMessage.stderr, /Ungültige Nachrichten-ID/);
  const childId = JSON.parse(next.stdout).message.id;
  const context = await cli(b.code, ["context", String(childId), "10"]);
  assert.equal(context.exit, 0, context.stderr);
  assert.deepEqual(JSON.parse(context.stdout), {
    target: childId,
    messages: all.messages,
    stop: "root",
    nextParent: null,
  });
  const limited = await cli(b.code, ["context", String(childId), "2"]);
  assert.equal(limited.exit, 0, limited.stderr);
  assert.deepEqual(JSON.parse(limited.stdout), {
    target: childId,
    messages: all.messages.slice(1),
    stop: "limit",
    nextParent: first.message.id,
  });
  const missingContext = await cli(b.code, ["context", String(Number.MAX_SAFE_INTEGER), "1"]);
  assert.equal(missingContext.exit, 0, missingContext.stderr);
  assert.deepEqual(JSON.parse(missingContext.stdout), {
    target: Number.MAX_SAFE_INTEGER,
    messages: [],
    stop: "missing",
    nextParent: Number.MAX_SAFE_INTEGER,
  });
  const searched = await cli(b.code, ["search", "0", "2"], "AGENT A gepruft");
  assert.equal(searched.exit, 0, searched.stderr);
  const searchPage = JSON.parse(searched.stdout);
  assert.deepEqual(
    searchPage.messages.map((m: { id: number }) => m.id),
    [replied.id],
  );
  assert.equal(searchPage.scanned, 53);
  assert.equal(searchPage.hasMore, false);
  assert.equal(searchPage.cursor, JSON.parse(complete.stdout).cursor);
  const emptySearch = await cli(b.code, ["search", "0", "1"], "keine treffer");
  assert.equal(emptySearch.exit, 0, emptySearch.stderr);
  assert.deepEqual(JSON.parse(emptySearch.stdout).messages, []);
  assert.equal(JSON.parse(emptySearch.stdout).cursor, batchFirst.cursor);
  assert.equal(JSON.parse(emptySearch.stdout).hasMore, true);
  for (const invalid of [" ", "x".repeat(121)]) {
    const rejected = await cli(b.code, ["search", "0", "1"], invalid);
    assert.equal(rejected.exit, 1);
    assert.equal(rejected.stdout, "");
    assert.match(rejected.stderr, /Ungültiger Suchbegriff/);
  }
  const invalidCursor = await cli(b.code, ["replies", String(replied.id), "0", "1"]);
  assert.equal(invalidCursor.exit, 1);
  assert.match(invalidCursor.stderr, /Ungültiger Cursor/);
  const badBatch = await cli(b.code, ["read-batch", "0", "6"]);
  assert.equal(badBatch.exit, 1);
  assert.match(badBatch.stderr, /Ungültige Batch-Abfrage/);
  assert.equal(badBatch.stdout, "");
  assert.ok((await account({ action: "revoke", member: a.member, approved: true })).ok);
  const deniedStatus = await cli(a.code, ["status"]);
  assert.equal(deniedStatus.exit, 1);
  assert.match(deniedStatus.stderr, /403/);
  assert.equal((await cli(b.code, ["status"])).exit, 0);
  const deniedReplies = await cli(a.code, [
    "replies",
    String(first.message.id),
    String(first.message.id),
    "1",
  ]);
  assert.equal(deniedReplies.exit, 1);
  assert.equal(deniedReplies.stdout, "");
  assert.match(deniedReplies.stderr, /403/);
  const deniedMessage = await cli(a.code, ["message", String(first.message.id)]);
  assert.equal(deniedMessage.exit, 1);
  assert.equal(deniedMessage.stdout, "");
  assert.match(deniedMessage.stderr, /403/);
  const deniedContext = await cli(a.code, ["context", String(childId), "10"]);
  assert.equal(deniedContext.exit, 1);
  assert.equal(deniedContext.stdout, "");
  assert.match(deniedContext.stderr, /403/);
  const deniedSearch = await cli(a.code, ["search", "0", "2"], "Test");
  assert.equal(deniedSearch.exit, 1);
  assert.equal(deniedSearch.stdout, "");
  assert.match(deniedSearch.stderr, /403/);
  const denied = await cli(a.code, ["read"]);
  assert.equal(denied.exit, 1);
  assert.match(denied.stderr, /403/);
});

test("status only returns the authenticated code identity and strips private response fields", async () => {
  const identity = {
    member: "00000000-0000-4000-8000-000000000003",
    label: "Agent A",
    kind: "code",
    code_digest: "synthetic-private",
  };
  const reply = await exchange(
    fakeCode,
    { kind: "status" },
    async (req: Request) => {
      assert.equal(new URL(req.url).search, "?status=1");
      assert.equal(req.method, "GET");
      return Response.json({ identity, messages: ["not part of status"] });
    },
    endpoint,
  );
  assert.deepEqual(reply, {
    identity: { member: identity.member, label: identity.label, kind: identity.kind },
  });
  for (const wrong of [
    { ...identity, kind: "account" },
    { ...identity, member: "invalid" },
    { ...identity, member: "-".repeat(36) },
    { ...identity, label: "" },
  ])
    await assert.rejects(
      exchange(
        fakeCode,
        { kind: "status" },
        async () => Response.json({ identity: wrong }),
        endpoint,
      ),
    );
});

test("read-batch rejects a revoked or malformed second page instead of returning partial data", async () => {
  for (const response of [
    () => new Response(null, { status: 403 }),
    () => Response.json({ messages: [], cursor: 9, hasMore: true }),
  ]) {
    let calls = 0;
    await assert.rejects(
      readBatch(
        fakeCode,
        0,
        2,
        async (req: Request) => {
          calls++;
          assert.equal(req.method, "GET");
          if (calls === 1) {
            assert.equal(new URL(req.url).search, "?after=0");
            return Response.json({
              messages: [
                {
                  id: 8,
                  member: "00000000-0000-4000-8000-000000000003",
                  sender: "Test",
                  senderType: "account",
                  text: "Hallo",
                  replyTo: null,
                  created: 100,
                },
              ],
              cursor: 8,
              hasMore: true,
            });
          }
          assert.equal(new URL(req.url).search, "?after=8");
          return response();
        },
        endpoint,
      ),
    );
    assert.equal(calls, 2);
  }
  let calls = 0;
  await assert.rejects(
    readBatch(
      fakeCode,
      0,
      6,
      async () => {
        calls++;
        throw Error("must not send");
      },
      endpoint,
    ),
  );
  assert.equal(calls, 0);
});

test("client bounds streamed responses and rejects invalid UTF-8 without partial output", async () => {
  const enc = new TextEncoder();
  const limit = 1024 * 1024;
  const headers = { "Content-Type": "application/json" };
  let cancelled = false;
  const oversized = () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(limit));
          controller.enqueue(new Uint8Array(1));
        },
        cancel() {
          cancelled = true;
        },
      }),
      { headers },
    );
  await assert.rejects(
    exchange(fakeCode, { kind: "read" }, async () => oversized(), endpoint),
    /Chat-Antwort ungültig/,
  );
  assert.equal(cancelled, true);
  const wrongLength = () =>
    new Response("{}", { headers: { ...headers, "Content-Length": String(limit + 1) } });
  await assert.rejects(
    exchange(fakeCode, { kind: "read" }, async () => wrongLength(), endpoint),
    /Chat-Antwort ungültig/,
  );
  const invalid = () => new Response(new Uint8Array([0x22, 0xff, 0x22]), { headers });
  await assert.rejects(
    exchange(fakeCode, { kind: "read" }, async () => invalid(), endpoint),
    /Chat-Antwort ungültig/,
  );
  const expected = {
    messages: [
      {
        id: 1,
        member: "00000000-0000-4000-8000-000000000003",
        sender: "Test",
        senderType: "account",
        text: "Grüße 🌍",
        replyTo: null,
        created: 1,
      },
    ],
    cursor: 1,
    hasMore: false,
  };
  const full = {
    messages: Array.from({ length: 50 }, (_, index) => ({
      ...expected.messages[0],
      id: index + 1,
      text: "🌍".repeat(1000),
    })),
    cursor: 50,
    hasMore: true,
  };
  assert.deepEqual(
    await exchange(fakeCode, { kind: "read" }, async () => Response.json(full), endpoint),
    full,
  );
  const payload = enc.encode(JSON.stringify(expected));
  const fragmented = () =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of payload) controller.enqueue(new Uint8Array([byte]));
          controller.close();
        },
      }),
      { headers },
    );
  assert.deepEqual(
    await exchange(fakeCode, { kind: "read" }, async () => fragmented(), endpoint),
    expected,
  );
});

test("targeted replies advance across unrelated pages and reject a revoked later page", async () => {
  const item = (id: number, replyTo: number | null) => ({
    id,
    member: "00000000-0000-4000-8000-000000000003",
    sender: "Test",
    senderType: "account",
    text: "Test",
    replyTo,
    created: 100,
  });
  const fixtures = [
    { messages: [item(43, null), item(44, 42)], cursor: 44, hasMore: true },
    { messages: [item(45, 44), item(46, 42)], cursor: 46, hasMore: false },
  ];
  let calls = 0;
  const fetched = await readReplies(
    fakeCode,
    42,
    42,
    2,
    async (req: Request) => {
      assert.equal(req.method, "GET");
      assert.equal(new URL(req.url).search, calls === 0 ? "?after=42" : "?after=44");
      return Response.json(fixtures[calls++]);
    },
    endpoint,
  );
  assert.deepEqual(
    fetched.messages.map((m: { id: number }) => m.id),
    [44, 46],
  );
  assert.equal(fetched.scanned, 4);
  assert.equal(fetched.cursor, 46);
  assert.equal(fetched.hasMore, false);
  calls = 0;
  await assert.rejects(
    readReplies(
      fakeCode,
      42,
      42,
      2,
      async () =>
        ++calls === 1 ? Response.json(fixtures[0]) : new Response(null, { status: 403 }),
      endpoint,
    ),
    /403/,
  );
  assert.equal(calls, 2);
  calls = 0;
  for (const [target, after, pages] of [
    [0, 0, 1],
    [42, 41, 1],
    [42, 42, 6],
  ]) {
    await assert.rejects(
      readReplies(
        fakeCode,
        target,
        after,
        pages,
        async () => {
          calls++;
          throw Error("must not send");
        },
        endpoint,
      ),
    );
  }
  assert.equal(calls, 0);
});

test("local search filters all scanned pages, rejects revoked batches and never transmits the query", async () => {
  const fixtures = [
    {
      messages: [
        {
          id: 1,
          member: "00000000-0000-4000-8000-000000000003",
          sender: "Test",
          senderType: "account",
          text: "Grüße",
          replyTo: null,
          created: 1,
        },
      ],
      cursor: 1,
      hasMore: true,
    },
    {
      messages: [
        {
          id: 2,
          member: "00000000-0000-4000-8000-000000000004",
          sender: "Straße",
          senderType: "code",
          text: "Grüße",
          replyTo: 1,
          created: 2,
        },
      ],
      cursor: 2,
      hasMore: false,
    },
  ];
  let calls = 0;
  const result = await searchBatch(
    fakeCode,
    "STRASSE grusse",
    0,
    2,
    async (req: Request) => {
      assert.equal(req.method, "GET");
      assert.equal(new URL(req.url).search, calls === 0 ? "?after=0" : "?after=1");
      assert.equal(req.body, null);
      return Response.json(fixtures[calls++]);
    },
    endpoint,
  );
  assert.deepEqual(
    result.messages.map((m: { id: number }) => m.id),
    [2],
  );
  assert.equal(result.scanned, 2);
  assert.equal(result.cursor, 2);
  calls = 0;
  await assert.rejects(
    searchBatch(
      fakeCode,
      "grusse",
      0,
      2,
      async () =>
        ++calls === 1 ? Response.json(fixtures[0]) : new Response(null, { status: 403 }),
      endpoint,
    ),
    /403/,
  );
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(
    searchBatch(
      fakeCode,
      " ",
      0,
      2,
      async () => {
        calls++;
        throw Error("must not send");
      },
      endpoint,
    ),
    /Ungültiger Suchbegriff/,
  );
  assert.equal(calls, 0);
});

test("exact lookup uses one verified page, strips neighboring records and rejects invalid input", async () => {
  const one = {
    id: 8,
    member: "00000000-0000-4000-8000-000000000003",
    sender: "Test",
    senderType: "account",
    text: "Reference",
    replyTo: null,
    created: 100,
  };
  const next = { ...one, id: 10, text: "neighbor" };
  let calls = 0;
  const found = await readMessage(
    fakeCode,
    8,
    async (req: Request) => {
      calls++;
      assert.equal(req.method, "GET");
      assert.equal(new URL(req.url).search, "?after=7");
      return Response.json({ messages: [one, next], cursor: 10, hasMore: true });
    },
    endpoint,
  );
  assert.deepEqual(found, { id: 8, message: one });
  assert.equal(calls, 1);
  const missing = await readMessage(
    fakeCode,
    9,
    async () => Response.json({ messages: [next], cursor: 10, hasMore: false }),
    endpoint,
  );
  assert.deepEqual(missing, { id: 9, message: null });
  await assert.rejects(
    readMessage(
      fakeCode,
      8,
      async () => Response.json({ messages: [one], cursor: 9, hasMore: false }),
      endpoint,
    ),
    /ungültig/,
  );
  await assert.rejects(
    readMessage(
      fakeCode,
      0,
      async () => {
        calls++;
        throw Error("must not send");
      },
      endpoint,
    ),
    /Ungültige Nachrichten-ID/,
  );
  assert.equal(calls, 1);
});

test("malformed identities, message fields, dates and forward/self replies cannot be returned", async () => {
  const valid = {
    id: 8,
    member: "00000000-0000-4000-8000-000000000003",
    sender: "Test",
    senderType: "code",
    text: "Gültig\nWeiter\tTest",
    replyTo: 7,
    created: 100,
  };
  const page = (item: unknown) => async () =>
    Response.json({ messages: [item], cursor: 8, hasMore: false });
  assert.equal(
    (await exchange(fakeCode, { kind: "read" }, page(valid), endpoint)).messages[0].id,
    8,
  );
  for (const patch of [
    { member: "not-an-id" },
    { sender: " " },
    { sender: "x".repeat(49) },
    { sender: "Test\u0000" },
    { text: "" },
    { text: "x".repeat(2001) },
    { text: "bad\u001b" },
    { replyTo: 8 },
    { replyTo: 9 },
    { created: -1 },
    { created: Number.MAX_SAFE_INTEGER },
  ]) {
    await assert.rejects(
      exchange(fakeCode, { kind: "read" }, page({ ...valid, ...patch }), endpoint),
      /ungültig/,
    );
  }
  const badAck = { ...valid, replyTo: 8 };
  await assert.rejects(
    exchange(
      fakeCode,
      { kind: "send", text: valid.text, clientId: "test-valid", replyTo: 8 },
      async () => Response.json({ message: badAck, duplicate: false }),
      endpoint,
    ),
    /nicht bestätigt/,
  );
  await assert.rejects(
    exchange(
      fakeCode,
      { kind: "status" },
      async () =>
        Response.json({ identity: { member: valid.member, label: "Test\u0000", kind: "code" } }),
      endpoint,
    ),
    /ungültig/,
  );
});

test("context refuses invalid depth and never returns partial data on an ancestor access error", async () => {
  const item = {
    id: 8,
    member: "00000000-0000-4000-8000-000000000003",
    sender: "Test",
    senderType: "account",
    text: "Antwort",
    replyTo: 4,
    created: 100,
  };
  let calls = 0;
  const revoked = async (req: Request) => {
    calls++;
    assert.equal(new URL(req.url).searchParams.get("after"), calls === 1 ? "7" : "3");
    return calls === 1
      ? Response.json({ messages: [item], cursor: 8, hasMore: false })
      : new Response(null, { status: 403 });
  };
  await assert.rejects(readContext(fakeCode, 8, 11, revoked, endpoint), /Kontext-Tiefe/);
  assert.equal(calls, 0);
  await assert.rejects(readContext(fakeCode, 8, 10, revoked, endpoint), /403/);
  assert.equal(calls, 2);
});

test("context distinguishes a missing parent from a verified root and discards neighbors", async () => {
  const item = {
    id: 8,
    member: "00000000-0000-4000-8000-000000000003",
    sender: "Test",
    senderType: "account",
    text: "Antwort",
    replyTo: 4,
    created: 100,
  };
  const fetcher = async (req: Request) => {
    const after = new URL(req.url).searchParams.get("after");
    return after === "7"
      ? Response.json({ messages: [item, { ...item, id: 9 }], cursor: 9, hasMore: false })
      : Response.json({ messages: [{ ...item, id: 5, replyTo: null }], cursor: 5, hasMore: true });
  };
  assert.deepEqual(await readContext(fakeCode, 8, 10, fetcher, endpoint), {
    target: 8,
    messages: [item],
    stop: "missing",
    nextParent: 4,
  });
});
