import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { createDraftQueue } from "./queue.mjs";
import { createTaskCodeStore } from "./task-code-store.mjs";
import { claimTask, handleTaskClaim } from "./task-claim.mjs";

const code = "A".repeat(43);
const endpoint = "http://127.0.0.1:4189/api/leitstelle/tasks/claim";

test("two actual CLI agents use separate codes: one exact claim wins, replay has no content", async (t) => {
  const db = new DatabaseSync(":memory:");
  const grants = new Set([
    "owner/task-one/agent-one",
    "owner/task-one/agent-two",
    "owner/task-two/agent-two",
  ]);
  const ownerAllowed = (owner) => owner === "owner";
  const codes = createTaskCodeStore(db, ownerAllowed);
  const a = codes.issue("owner", "agent-one", true);
  const b = codes.issue("owner", "agent-two", true);
  const queue = createDraftQueue(db, {
    ownerAllowed,
    grantAllowed: (owner, task, agent) => grants.has([owner, task, agent].join("/")),
  });
  const instructions = "Prüfe die Darstellung.";
  assert.equal(
    queue.offer("owner", { task: "task-one", agent: "agent-one", approved: true, instructions }),
    "offered",
  );
  assert.equal(
    queue.offer("owner", {
      task: "task-two",
      agent: "agent-two",
      approved: true,
      instructions: "Prüfe das Menü.",
    }),
    "offered",
  );
  const server = createServer(async (req, res) => {
    const response = await handleTaskClaim(
      new Request("http://127.0.0.1:" + server.address().port + req.url, {
        method: req.method,
        headers: req.headers,
        body: req.method === "POST" ? req : undefined,
        duplex: "half",
      }),
      { authenticateTaskCode: codes.authenticate, queue },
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
  const url = "http://127.0.0.1:" + server.address().port + "/api/leitstelle/tasks/claim";
  async function cli(credential, task, claimId) {
    const child = spawn(
      process.execPath,
      [new URL("./task-claim.mjs", import.meta.url).pathname, "claim", task, claimId],
      {
        env: {
          ...process.env,
          ALO_LEITSTELLE_TASK_TEST_CODE: credential.code,
          ALO_LEITSTELLE_TASK_CLAIM_TEST_URL: url,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    const [exit] = await once(child, "close");
    assert.ok(!stdout.includes(credential.code) && !stderr.includes(credential.code));
    return { exit, stdout, stderr };
  }
  const [first, wrong] = await Promise.all([
    cli(a, "task-one", "claim-one"),
    cli(b, "task-one", "claim-two"),
  ]);
  assert.equal(first.exit, 0);
  assert.deepEqual(JSON.parse(first.stdout), { task: "task-one", state: "claimed", instructions });
  assert.equal(wrong.exit, 1);
  assert.equal(wrong.stdout, "");
  const replay = await cli(a, "task-one", "claim-one");
  assert.deepEqual(JSON.parse(replay.stdout), { task: "task-one", state: "already-claimed" });
  assert.equal((await cli(a, "task-one", "claim-new")).exit, 1);
  assert.equal((await cli({ code }, "task-two", "claim-two")).exit, 1);
  grants.delete("owner/task-one/agent-one");
  assert.equal((await cli(a, "task-one", "claim-one")).exit, 1);
  codes.revoke("owner", b.id, true);
  assert.equal((await cli(b, "task-two", "claim-two")).exit, 1);
  assert.equal(queue.overview("owner").counts.claimed, 1);
  assert.equal(queue.overview("owner").counts.offered, 1);
  assert.equal(queue.activity("owner").events.length, 3);
});

test("rejects foreign URL, cookies, browser origins, injection and malformed or oversized body before claim", async () => {
  let calls = 0;
  const deps = {
    authenticateTaskCode: () => {
      calls++;
      return null;
    },
    queue: {},
  };
  const make = (body, extra = {}) =>
    new Request(endpoint, {
      method: "POST",
      headers: { authorization: "Bearer " + code, "content-type": "application/json", ...extra },
      body,
    });
  for (const request of [
    make(JSON.stringify({ task: "task-one", claimId: "claim-one", owner: "owner" })),
    make(JSON.stringify({ task: "task-one", claimId: "claim-one" }), {
      origin: "http://127.0.0.1:4189",
    }),
    make(JSON.stringify({ task: "task-one", claimId: "claim-one" }), { cookie: "session=abc" }),
    make("x".repeat(1025)),
    make(JSON.stringify({ task: "?", claimId: "claim-one" })),
    new Request(endpoint),
  ])
    assert.ok((await handleTaskClaim(request, deps)).status >= 400);
  assert.equal(calls, 0);
  for (const url of [
    "https://alo-web.lovable.app/api/leitstelle/tasks/claim",
    endpoint + "?owner=owner",
    endpoint.replace("127.0.0.1", "localhost"),
  ])
    await assert.rejects(
      claimTask(code, "task-one", "claim-one", url, async () => {
        calls++;
        return Response.json({});
      }),
    );
  assert.equal(calls, 0);
});

test("client rejects ambiguous acknowledgments, does not reattempt after lost response", async () => {
  let attempts = 0;
  const good = {
    task: "task-one",
    claimId: "claim-one",
    state: "claimed",
    instructions: "Lokaler Test.",
  };
  for (const value of [
    { ...good, task: "task-other" },
    { ...good, claimId: "claim-other" },
    { ...good, instructions: "secret: unexpected" },
    { ...good, state: "already-claimed" },
    { ...good, debug: "a".repeat(9000) },
  ])
    await assert.rejects(
      claimTask(code, "task-one", "claim-one", endpoint, async () => Response.json(value)),
    );
  await assert.rejects(
    claimTask(code, "task-one", "claim-one", endpoint, async () => {
      attempts++;
      throw Error("Connection lost");
    }),
  );
  assert.equal(attempts, 1);
  assert.deepEqual(
    await claimTask(code, "task-one", "claim-one", endpoint, async () =>
      Response.json({ ...good, extra: "ignored" }),
    ),
    { task: "task-one", state: "claimed", instructions: "Lokaler Test." },
  );
});
