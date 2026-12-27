import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { createDraftQueue } from "./queue.mjs";
import { createTaskCodeStore } from "./task-code-store.mjs";
import { finishTask, handleTaskFinish } from "./task-finish.mjs";

const code = "A".repeat(43);
const endpoint = "http://127.0.0.1:4189/api/leitstelle/tasks/finish";

test("independent CLI agents can finish only their exact claimed assignment; changed result never overwrites", async (t) => {
  const db = new DatabaseSync(":memory:");
  const ownerAllowed = (owner) => owner === "owner";
  const grants = new Set([
    "owner/task-one/agent-one",
    "owner/task-one/agent-two",
    "owner/task-two/agent-two",
  ]);
  const codes = createTaskCodeStore(db, ownerAllowed);
  const a = codes.issue("owner", "agent-one", true);
  const b = codes.issue("owner", "agent-two", true);
  const queue = createDraftQueue(db, {
    ownerAllowed,
    grantAllowed: (...parts) => grants.has(parts.join("/")),
  });
  for (const [task, agent] of [
    ["task-one", "agent-one"],
    ["task-two", "agent-two"],
  ])
    assert.equal(
      queue.offer("owner", { task, agent, instructions: "Prüfe das Menü.", approved: true }),
      "offered",
    );
  assert.equal(queue.claim("owner", "task-one", "agent-one", "claim-one").state, "claimed");
  assert.equal(queue.claim("owner", "task-two", "agent-two", "claim-two").state, "claimed");
  const server = createServer(async (req, res) => {
    const response = await handleTaskFinish(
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
  const url = "http://127.0.0.1:" + server.address().port + "/api/leitstelle/tasks/finish";
  async function cli(credential, task, claimId, result) {
    const child = spawn(
      process.execPath,
      [new URL("./task-finish.mjs", import.meta.url).pathname, "finish", task, claimId],
      {
        env: {
          ...process.env,
          ALO_LEITSTELLE_TASK_TEST_CODE: credential.code,
          ALO_LEITSTELLE_TASK_FINISH_TEST_URL: url,
        },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.stdin.end(JSON.stringify(result));
    const [exit] = await once(child, "close");
    assert.ok(!stdout.includes(credential.code) && !stderr.includes(credential.code));
    assert.ok(!stdout.includes(result) && !stderr.includes(result));
    return { exit, stdout };
  }
  const result = "Die lokale Ansicht wurde geprüft.";
  const [yes, no] = await Promise.all([
    cli(a, "task-one", "claim-one", result),
    cli(b, "task-one", "claim-one", result),
  ]);
  assert.equal(yes.exit, 0);
  assert.deepEqual(JSON.parse(yes.stdout), { task: "task-one", state: "done" });
  assert.equal(no.exit, 1);
  assert.equal(no.stdout, "");
  assert.deepEqual(JSON.parse((await cli(a, "task-one", "claim-one", result)).stdout), {
    task: "task-one",
    state: "duplicate",
  });
  assert.equal((await cli(a, "task-one", "claim-one", "Anderer Bericht.")).exit, 1);
  assert.equal((await cli(a, "task-one", "claim-other", result)).exit, 1);
  grants.delete("owner/task-one/agent-one");
  assert.equal((await cli(a, "task-one", "claim-one", result)).exit, 1);
  codes.revoke("owner", b.id, true);
  assert.equal((await cli(b, "task-two", "claim-two", result)).exit, 1);
  assert.equal(queue.overview("owner").counts.done, 1);
  assert.equal(queue.overview("owner").counts.claimed, 1);
  assert.equal(queue.activity("owner").events.length, 5);
  assert.equal(
    db.prepare("SELECT result FROM task_offers WHERE task=?").get("task-one").result,
    result,
  );
});

test("reject malformed or excessive payloads and browser identity before accessing the queue", async () => {
  let calls = 0;
  const deps = {
    authenticateTaskCode: () => {
      calls++;
      return null;
    },
    queue: {},
  };
  const data = { task: "task-one", claimId: "claim-one", result: "Geprüft." };
  const request = (body, headers = {}, url = endpoint) =>
    new Request(url, {
      method: "POST",
      headers: { authorization: "Bearer " + code, "content-type": "application/json", ...headers },
      body,
    });
  for (const item of [
    request(JSON.stringify({ ...data, owner: "other" })),
    request(JSON.stringify({ ...data, result: "token abc" })),
    request(JSON.stringify({ ...data, result: "x".repeat(5000) })),
    request(JSON.stringify(data), { origin: "http://localhost" }),
    request(JSON.stringify(data), { cookie: "session=1" }),
    request(JSON.stringify(data), {}, endpoint + "?owner=other"),
    request("{"),
  ])
    assert.equal((await handleTaskFinish(item, deps)).ok, false);
  assert.equal(calls, 0);
});

test("client accepts only exact acknowledgments; loss never retries", async () => {
  const send = (value) => async () => Response.json(value);
  for (const value of [
    { task: "wrong", claimId: "claim-one", state: "done" },
    { task: "task-one", claimId: "claim-one", state: "claimed" },
    { task: "task-one", claimId: "claim-one", state: "done", result: "unrelated" },
    { task: "task-one", claimId: "claim-other", state: "done" },
  ])
    await assert.rejects(
      finishTask(code, "task-one", "claim-one", "Geprüft.", endpoint, send(value)),
    );
  let calls = 0;
  await assert.rejects(
    finishTask(code, "task-one", "claim-one", "Geprüft.", endpoint, async () => {
      calls++;
      throw Error("lost");
    }),
  );
  assert.equal(calls, 1);
  assert.deepEqual(
    await finishTask(
      code,
      "task-one",
      "claim-one",
      "Geprüft.",
      endpoint,
      send({ task: "task-one", claimId: "claim-one", state: "duplicate" }),
    ),
    { task: "task-one", state: "duplicate" },
  );
});
