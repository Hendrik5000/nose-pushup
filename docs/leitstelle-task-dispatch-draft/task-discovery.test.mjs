import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDraftQueue } from "./queue.mjs";
import { createTaskCodeStore } from "./task-code-store.mjs";
import { handleTaskDiscovery, readTaskPage } from "./task-discovery.mjs";
const codeA = "A".repeat(43),
  codeB = "B".repeat(43),
  chatOnly = "C".repeat(43);
const endpoint = "http://127.0.0.1:4189/api/leitstelle/tasks";

test("two actual CLI agents see only separately granted tasks via real local HTTP", async (t) => {
  const db = new DatabaseSync(":memory:");
  const grants = new Set([
    "owner/task-one/agent-one",
    "owner/task-two/agent-two",
    "other/task-three/agent-one",
  ]);
  const codes = createTaskCodeStore(db, (owner) => ["owner", "other"].includes(owner));
  const aCredential = codes.issue("owner", "agent-one", true);
  const bCredential = codes.issue("owner", "agent-two", true);
  assert.ok(aCredential && bCredential);
  const codeA = aCredential.code;
  const codeB = bCredential.code;
  const queue = createDraftQueue(db, {
    ownerAllowed: (owner) => ["owner", "other"].includes(owner),
    grantAllowed: (owner, task, agent) => grants.has([owner, task, agent].join("/")),
  });
  for (const [owner, task, agent] of [
    ["owner", "task-one", "agent-one"],
    ["owner", "task-two", "agent-two"],
    ["other", "task-three", "agent-one"],
  ])
    assert.equal(
      queue.offer(owner, { task, agent, instructions: "Nur zur lokalen Prüfung.", approved: true }),
      "offered",
    );
  const server = createServer(async (req, res) => {
    const response = await handleTaskDiscovery(
      new Request("http://127.0.0.1:" + server.address().port + req.url, {
        method: req.method,
        headers: req.headers,
      }),
      { authenticateTaskCode: (code) => codes.authenticate(code), queue },
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/leitstelle/tasks";
  async function cli(code, ...args) {
    const child = spawn(
      process.execPath,
      [new URL("./task-discovery.mjs", import.meta.url).pathname, "read", ...args],
      {
        env: {
          ...process.env,
          ALO_LEITSTELLE_TASK_TEST_CODE: code,
          ALO_LEITSTELLE_TASK_TEST_URL: url,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (v) => (stdout += v));
    child.stderr.on("data", (v) => (stderr += v));
    const [exit] = await once(child, "close");
    return { exit, stdout, stderr };
  }
  const [a, b] = await Promise.all([cli(codeA), cli(codeB)]);
  assert.equal(a.exit, 0);
  assert.equal(b.exit, 0);
  assert.deepEqual(JSON.parse(a.stdout), {
    tasks: [{ task: "task-one", status: "offered" }],
    cursor: "task-one",
    hasMore: false,
  });
  assert.deepEqual(JSON.parse(b.stdout), {
    tasks: [{ task: "task-two", status: "offered" }],
    cursor: "task-two",
    hasMore: false,
  });
  assert.equal(queue.activity("owner").events.length, 2);
  assert.equal((await cli(chatOnly)).exit, 1);
  grants.delete("owner/task-one/agent-one");
  assert.deepEqual(JSON.parse((await cli(codeA)).stdout), {
    tasks: [],
    cursor: null,
    hasMore: false,
  });
  assert.equal(codes.revoke("owner", bCredential.id, true), true);
  const revoked = await cli(codeB);
  assert.equal(revoked.exit, 1);
  assert.equal(revoked.stdout, "");
  assert.ok(!revoked.stderr.includes(codeB));
  assert.equal(queue.activity("owner").events.length, 2);
});

test("rejects foreign URL, query identity injection, cookie and mutation", async () => {
  let calls = 0;
  const fetcher = async () => {
    calls++;
    return Response.json({});
  };
  for (const url of [
    "https://alo-web.lovable.app/api/leitstelle/tasks",
    "http://localhost:4189/api/leitstelle/tasks",
    endpoint + "?owner=owner",
    "http://127.0.0.1:4189/api/leitstelle/chat",
  ])
    await assert.rejects(readTaskPage(codeA, null, url, fetcher));
  assert.equal(calls, 0);
  const deps = {
    authenticateTaskCode: async () => {
      calls++;
      return null;
    },
    queue: {},
  };
  for (const request of [
    new Request(endpoint + "?owner=owner", { headers: { authorization: "Bearer " + codeA } }),
    new Request(endpoint, { method: "POST", headers: { authorization: "Bearer " + codeA } }),
    new Request(endpoint, { headers: { authorization: "Bearer " + codeA, cookie: "session=abc" } }),
    new Request(endpoint, {
      headers: { authorization: "Bearer " + codeA, origin: "http://127.0.0.1:4189" },
    }),
  ])
    assert.ok((await handleTaskDiscovery(request, deps)).status >= 400);
  assert.equal(calls, 0);
});

test("client validates cursor, status, ordering, cap and drops unexpected response fields", async () => {
  const send = (value) => async () => Response.json(value);
  let page = await readTaskPage(
    codeA,
    null,
    endpoint,
    send({
      tasks: [{ task: "task-one", status: "claimed", result: "private" }],
      cursor: "task-one",
      hasMore: false,
      secret: "ignored",
    }),
  );
  assert.deepEqual(page, {
    tasks: [{ task: "task-one", status: "claimed" }],
    cursor: "task-one",
    hasMore: false,
  });
  for (const value of [
    { tasks: [{ task: "task-one", status: "cancelled" }], cursor: "task-one", hasMore: false },
    {
      tasks: [
        { task: "task-two", status: "done" },
        { task: "task-one", status: "done" },
      ],
      cursor: "task-one",
      hasMore: false,
    },
    { tasks: [], cursor: "task-one", hasMore: false },
    { tasks: [], cursor: null, hasMore: true },
    { tasks: [], cursor: null, hasMore: false, debug: "x".repeat(17000) },
  ])
    await assert.rejects(readTaskPage(codeA, null, endpoint, send(value)));
});

test("fifty visible task IDs page forward, revoked entries remain hidden and history is unchanged", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const ids = Array.from({ length: 53 }, (_, index) => "task-" + String(index).padStart(3, "0"));
  const grants = new Set(ids);
  const queue = createDraftQueue(db, {
    ownerAllowed: (owner) => owner === "owner",
    grantAllowed: (owner, task, agent) =>
      owner === "owner" && agent === "agent-one" && grants.has(task),
  });
  for (const task of ids)
    assert.equal(
      queue.offer("owner", {
        task,
        agent: "agent-one",
        instructions: "Lokale Prüfung.",
        approved: true,
      }),
      "offered",
    );
  grants.delete(ids[7]);
  grants.delete(ids[52]);
  const fetcher = (url, options) =>
    handleTaskDiscovery(new Request(url, options), {
      authenticateTaskCode: async (code) =>
        code === codeA ? { owner: "owner", agent: "agent-one" } : null,
      queue,
    });
  const first = await readTaskPage(codeA, null, endpoint, fetcher);
  assert.equal(first.tasks.length, 50);
  assert.equal(first.hasMore, true);
  const second = await readTaskPage(codeA, first.cursor, endpoint, fetcher);
  assert.equal(second.tasks.length, 1);
  assert.equal(second.hasMore, false);
  assert.deepEqual(
    [...first.tasks, ...second.tasks].map((item) => item.task),
    ids.filter((id) => grants.has(id)),
  );
  assert.equal(queue.overview("owner").counts.offered, 53);
});

test("owner approves a separate hashed task credential, revokes it and explicitly issues a new one", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const owners = new Set(["owner", "other"]);
  const codes = createTaskCodeStore(db, (owner) => owners.has(owner));
  assert.equal(codes.issue("unauthorized", "agent-one", true), null);
  assert.equal(codes.issue("owner", "agent-one", false), null);
  const issued = codes.issue("owner", "agent-one", true);
  assert.ok(issued);
  assert.equal(codes.issue("owner", "agent-one", true), null);
  assert.deepEqual(codes.authenticate(issued.code), { owner: "owner", agent: "agent-one" });
  const row = db.prepare("SELECT * FROM task_test_codes WHERE id=?").get(issued.id);
  assert.equal(row.digest.length, 64);
  assert.ok(!JSON.stringify(row).includes(issued.code));
  assert.equal(codes.authenticate(chatOnly), null);
  assert.equal(codes.revoke("other", issued.id, true), false);
  assert.equal(codes.revoke("owner", issued.id, false), false);
  assert.equal(codes.revoke("owner", issued.id, true), true);
  assert.equal(codes.authenticate(issued.code), null);
  const next = codes.issue("owner", "agent-one", true);
  assert.ok(next && next.code !== issued.code);
  assert.deepEqual(codes.authenticate(next.code), { owner: "owner", agent: "agent-one" });
  owners.delete("owner");
  assert.equal(codes.authenticate(next.code), null);
});

test("revoked code is denied by a second database connection, including after reopening", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "alo-task-code-fixture-"));
  const file = join(dir, "test.sqlite");
  const writer = new DatabaseSync(file);
  const reader = new DatabaseSync(file);
  t.after(() => {
    writer.close();
    reader.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const ownerAllowed = (owner) => owner === "owner";
  const issue = createTaskCodeStore(writer, ownerAllowed);
  const authenticate = createTaskCodeStore(reader, ownerAllowed);
  const credential = issue.issue("owner", "agent-one", true);
  assert.ok(credential);
  assert.deepEqual(authenticate.authenticate(credential.code), {
    owner: "owner",
    agent: "agent-one",
  });
  assert.ok(!readFileSync(file).includes(Buffer.from(credential.code)));
  assert.equal(issue.revoke("owner", credential.id, true), true);
  assert.equal(authenticate.authenticate(credential.code), null);
  const reopened = new DatabaseSync(file);
  try {
    assert.equal(createTaskCodeStore(reopened, ownerAllowed).authenticate(credential.code), null);
  } finally {
    reopened.close();
  }
});
