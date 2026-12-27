import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { createDraftQueue } from "./queue.mjs";

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "alo-isolated-queue-"));
  const file = join(dir, "draft.sqlite");
  const a = new DatabaseSync(file);
  const b = new DatabaseSync(file);
  const grants = new Set([
    "owner/task-one/agent-one",
    "owner/task-one/agent-two",
    "owner/task-two/agent-two",
  ]);
  const auth = {
    ownerAllowed: (owner) => owner === "owner",
    grantAllowed: (owner, task, agent) => grants.has([owner, task, agent].join("/")),
  };
  t.after(() => {
    a.close();
    b.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { first: createDraftQueue(a, auth), second: createDraftQueue(b, auth), grants, file };
}
const offer = {
  task: "task-one",
  agent: "agent-one",
  instructions: "Prüfe die Darstellung.",
  approved: true,
};
test("owner approves a single offer; exact replay is idempotent", (t) => {
  const { first } = setup(t);
  assert.equal(first.offer("other", offer), "denied");
  assert.equal(first.offer("owner", { ...offer, approved: false }), "denied");
  assert.equal(first.offer("owner", { ...offer, instructions: "secret: not allowed" }), "denied");
  assert.equal(first.offer("owner", offer), "offered");
  assert.equal(first.offer("owner", offer), "duplicate");
  assert.equal(first.offer("owner", { ...offer, agent: "agent-two" }), "conflict");
  assert.equal(first.list("owner").length, 1);
  assert.equal(first.list("other"), null);
});
test("atomic claim across two connections; no content on duplicate or wrong agent", (t) => {
  const { first, second } = setup(t);
  first.offer("owner", offer);
  assert.deepEqual(second.claim("owner", "task-one", "agent-two", "claim-two"), {
    state: "unavailable",
  });
  assert.deepEqual(first.claim("owner", "task-one", "agent-one", "claim-one"), {
    state: "claimed",
    instructions: offer.instructions,
  });
  assert.deepEqual(second.claim("owner", "task-one", "agent-one", "claim-one"), {
    state: "already-claimed",
  });
  assert.deepEqual(second.claim("owner", "task-one", "agent-one", "claim-two"), {
    state: "unavailable",
  });
  assert.deepEqual(second.claim("other", "task-one", "agent-one", "claim-one"), {
    state: "denied",
  });
});
test("only the correct claim may finish, and result replay cannot overwrite", (t) => {
  const { first, second } = setup(t);
  first.offer("owner", offer);
  assert.equal(
    second.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"),
    "unavailable",
  );
  first.claim("owner", "task-one", "agent-one", "claim-one");
  assert.equal(
    second.finish("owner", "task-one", "agent-one", "wrong-claim", "Fertig"),
    "unavailable",
  );
  assert.equal(
    second.finish("owner", "task-one", "agent-two", "claim-one", "Fertig"),
    "unavailable",
  );
  assert.equal(second.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "done");
  assert.equal(first.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "duplicate");
  assert.equal(
    first.finish("owner", "task-one", "agent-one", "claim-one", "Geändert"),
    "unavailable",
  );
  assert.deepEqual(first.list("owner"), [
    { task: "task-one", agent: "agent-one", status: "done", result: "Fertig" },
  ]);
});
test("revoked grant immediately denies dispatch and claim/finish", (t) => {
  const { first, second, grants } = setup(t);
  first.offer("owner", offer);
  first.claim("owner", "task-one", "agent-one", "claim-one");
  grants.delete("owner/task-one/agent-one");
  assert.equal(first.offer("owner", offer), "denied");
  assert.deepEqual(second.claim("owner", "task-one", "agent-one", "claim-one"), {
    state: "denied",
  });
  assert.equal(second.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "denied");
  assert.equal(first.list("owner")[0].status, "claimed");
});

test("owner may cancel an unclaimed offer, never silently cancel or reassign a running one", (t) => {
  const { first, second } = setup(t);
  first.offer("owner", offer);
  assert.equal(first.cancel("other", "task-one", true), "denied");
  assert.equal(first.cancel("owner", "task-one", false), "denied");
  assert.equal(first.cancel("owner", "task-one", true), "cancelled");
  assert.deepEqual(second.claim("owner", "task-one", "agent-one", "claim-one"), {
    state: "unavailable",
  });
  assert.equal(second.cancel("owner", "task-one", true), "duplicate");
  assert.equal(second.offer("owner", offer), "duplicate");
  const secondOffer = { ...offer, task: "task-two", agent: "agent-two" };
  first.offer("owner", secondOffer);
  second.claim("owner", "task-two", "agent-two", "claim-two");
  assert.equal(first.cancel("owner", "task-two", true), "unavailable");
  assert.equal(first.list("owner")[1].status, "claimed");
});

test("simultaneously released independent workers have exactly one winning claim", async (t) => {
  const { first, file } = setup(t);
  first.offer("owner", offer);
  const gate = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT);
  let ready = 0;
  const workers = ["claim-one", "claim-two"].map(
    (claimId) =>
      new Worker(new URL("./claim-worker.mjs", import.meta.url), {
        workerData: { file, gate, claimId },
      }),
  );
  t.after(() => Promise.all(workers.map((worker) => worker.terminate())));
  const results = await Promise.all(
    workers.map(
      (worker) =>
        new Promise((resolve, reject) => {
          worker.on("error", reject);
          worker.on("message", (message) => {
            if (message.ready) {
              if (++ready === 2) {
                const view = new Int32Array(gate);
                Atomics.store(view, 0, 1);
                Atomics.notify(view, 0, 2);
              }
            } else if (message.result) {
              resolve(message.result);
            }
          });
          worker.on("exit", (code) => {
            if (code !== 0) reject(new Error("worker exited " + code));
          });
        }),
    ),
  );
  assert.equal(ready, 2);
  assert.deepEqual(results.map((result) => result.state).sort(), ["claimed", "unavailable"]);
  assert.equal(results.filter((result) => "instructions" in result).length, 1);
});

test("agent discovery returns only its granted task identifiers and statuses, never content", (t) => {
  const { first, second, grants } = setup(t);
  first.offer("owner", offer);
  first.offer("owner", { ...offer, task: "task-two", agent: "agent-two" });
  assert.deepEqual(second.discover("owner", "agent-one"), {
    state: "ok",
    tasks: [{ task: "task-one", status: "offered" }],
    cursor: "task-one",
    hasMore: false,
  });
  assert.deepEqual(second.discover("owner", "agent-two").tasks, [
    { task: "task-two", status: "offered" },
  ]);
  assert.deepEqual(second.discover("other", "agent-one").tasks, []);
  assert.deepEqual(second.discover("owner", "agent-one", "invalid cursor"), { state: "denied" });
  assert.equal(first.list("owner")[0].status, "offered");
  first.claim("owner", "task-one", "agent-one", "claim-one");
  assert.deepEqual(second.discover("owner", "agent-one").tasks, [
    { task: "task-one", status: "claimed" },
  ]);
  first.finish("owner", "task-one", "agent-one", "claim-one", "Fertig");
  assert.deepEqual(second.discover("owner", "agent-one").tasks, [
    { task: "task-one", status: "done" },
  ]);
  grants.delete("owner/task-one/agent-one");
  assert.deepEqual(second.discover("owner", "agent-one").tasks, []);
  first.cancel("owner", "task-two", true);
  assert.deepEqual(second.discover("owner", "agent-two").tasks, []);
});

test("discovery is bounded, cursor advances only over visible grants and skips revoked tasks", (t) => {
  const { first, second, grants } = setup(t);
  for (let i = 0; i < 55; i++) {
    const task = "task-" + String(i).padStart(3, "0");
    grants.add("owner/" + task + "/agent-one");
    assert.equal(first.offer("owner", { ...offer, task }), "offered");
  }
  grants.delete("owner/task-010/agent-one");
  const page = second.discover("owner", "agent-one");
  assert.equal(page.tasks.length, 50);
  assert.equal(page.hasMore, true);
  assert.equal(page.cursor, "task-050");
  assert.equal(
    page.tasks.some((row) => row.task === "task-010"),
    false,
  );
  grants.delete("owner/task-052/agent-one");
  const rest = second.discover("owner", "agent-one", page.cursor);
  assert.deepEqual(
    rest.tasks.map((row) => row.task),
    ["task-051", "task-053", "task-054"],
  );
  assert.equal(rest.hasMore, false);
  assert.equal(rest.cursor, "task-054");
  assert.deepEqual(second.discover("owner", "agent-one", rest.cursor), {
    state: "ok",
    tasks: [],
    cursor: "task-054",
    hasMore: false,
  });
});

test("owner overview separates revoked pending claims from actual stored completion", (t) => {
  const { first, second, grants } = setup(t);
  first.offer("owner", offer);
  first.offer("owner", { ...offer, task: "task-two", agent: "agent-two" });
  second.claim("owner", "task-one", "agent-one", "claim-one");
  grants.delete("owner/task-one/agent-one");
  grants.delete("owner/task-two/agent-two");
  assert.equal(first.overview("other"), null);
  const review = first.overview("owner");
  assert.deepEqual(review, {
    counts: { offered: 1, claimed: 1, done: 0, cancelled: 0, needsReview: 2 },
    needsReview: [
      { task: "task-one", agent: "agent-one", status: "claimed" },
      { task: "task-two", agent: "agent-two", status: "offered" },
    ],
  });
  assert.equal(first.list("owner")[0].status, "claimed");
  assert.equal(first.cancel("owner", "task-one", true), "unavailable");
  assert.equal(first.cancel("owner", "task-two", true), "cancelled");
  assert.deepEqual(first.overview("owner").counts, {
    offered: 0,
    claimed: 1,
    done: 0,
    cancelled: 1,
    needsReview: 1,
  });
});

test("completed work remains recorded after grant revocation without claiming the agent is online", (t) => {
  const { first, grants } = setup(t);
  first.offer("owner", offer);
  first.claim("owner", "task-one", "agent-one", "claim-one");
  first.finish("owner", "task-one", "agent-one", "claim-one", "Fertig");
  grants.delete("owner/task-one/agent-one");
  assert.deepEqual(first.overview("owner"), {
    counts: { offered: 0, claimed: 0, done: 1, cancelled: 0, needsReview: 0 },
    needsReview: [],
  });
  assert.equal(first.list("owner")[0].result, "Fertig");
});

const replacement = {
  task: "task-one",
  expectedAgent: "agent-one",
  replacementTask: "task-new",
  replacementAgent: "agent-two",
  approved: true,
};
test("owner may explicitly replace only an unclaimed offer with a fresh granted task", (t) => {
  const { first, second, grants } = setup(t);
  first.offer("owner", offer);
  assert.equal(first.replaceOffer("owner", replacement), "denied");
  grants.add("owner/task-new/agent-two");
  assert.equal(first.replaceOffer("other", replacement), "denied");
  assert.equal(first.replaceOffer("owner", { ...replacement, approved: false }), "denied");
  assert.equal(
    first.replaceOffer("owner", { ...replacement, replacementTask: "task-one" }),
    "denied",
  );
  assert.equal(
    first.replaceOffer("owner", { ...replacement, expectedAgent: "agent-three" }),
    "unavailable",
  );
  assert.equal(first.replaceOffer("owner", replacement), "replaced");
  assert.equal(second.replaceOffer("owner", replacement), "duplicate");
  assert.deepEqual(second.claim("owner", "task-one", "agent-one", "claim-old"), {
    state: "unavailable",
  });
  assert.deepEqual(second.claim("owner", "task-new", "agent-two", "claim-new"), {
    state: "claimed",
    instructions: offer.instructions,
  });
  assert.deepEqual(first.overview("owner").counts, {
    offered: 0,
    claimed: 1,
    done: 0,
    cancelled: 1,
    needsReview: 0,
  });
});
test("replacement collision rolls back and already claimed task cannot be moved", (t) => {
  const { first, second, grants } = setup(t);
  grants.add("owner/task-new/agent-two");
  first.offer("owner", offer);
  first.offer("owner", { ...offer, task: "task-new", agent: "agent-two" });
  assert.equal(first.replaceOffer("owner", replacement), "conflict");
  assert.equal(first.getReplacement("owner", "task-one"), null);
  assert.equal(first.list("owner").find((row) => row.task === "task-one").status, "offered");
  second.claim("owner", "task-one", "agent-one", "claim-one");
  grants.add("owner/task-next/agent-two");
  assert.equal(
    first.replaceOffer("owner", { ...replacement, replacementTask: "task-next" }),
    "unavailable",
  );
  assert.equal(
    first.list("owner").some((row) => row.task === "task-next"),
    false,
  );
});

test("racing replacement and acceptance cannot both win across independent workers", async (t) => {
  const { first, file, grants } = setup(t);
  grants.add("owner/task-new/agent-two");
  first.offer("owner", offer);
  const gate = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT);
  let ready = 0;
  const workers = [
    new Worker(new URL("./claim-worker.mjs", import.meta.url), {
      workerData: { file, gate, claimId: "claim-one" },
    }),
    new Worker(new URL("./claim-worker.mjs", import.meta.url), {
      workerData: { file, gate, replacement },
    }),
  ];
  t.after(() => Promise.all(workers.map((worker) => worker.terminate())));
  const [claimResult, replaceResult] = await Promise.all(
    workers.map(
      (worker) =>
        new Promise((resolve, reject) => {
          worker.on("error", reject);
          worker.on("message", (value) => {
            if (value.ready) {
              if (++ready === 2) {
                Atomics.store(new Int32Array(gate), 0, 1);
                Atomics.notify(new Int32Array(gate), 0, 2);
              }
            } else resolve(value.result);
          });
        }),
    ),
  );
  assert.equal(Number(claimResult.state === "claimed") + Number(replaceResult === "replaced"), 1);
  const counts = first.overview("owner").counts;
  if (replaceResult === "replaced") {
    assert.deepEqual(counts, { offered: 1, claimed: 0, done: 0, cancelled: 1, needsReview: 0 });
    assert.equal(claimResult.state, "unavailable");
    assert.deepEqual(first.getReplacement("owner", "task-one"), {
      previousTask: "task-one",
      replacementTask: "task-new",
    });
  } else {
    assert.equal(replaceResult, "unavailable");
    assert.equal(first.getReplacement("owner", "task-one"), null);
    assert.deepEqual(counts, { offered: 0, claimed: 1, done: 0, cancelled: 0, needsReview: 0 });
  }
});

test("owner can reconcile the recorded replacement after retries and revocation without exposing content", (t) => {
  const { first, second, grants } = setup(t);
  grants.add("owner/task-new/agent-two");
  first.offer("owner", offer);
  assert.equal(first.getReplacement("owner", "task-one"), null);
  assert.equal(first.replaceOffer("owner", replacement), "replaced");
  assert.deepEqual(second.getReplacement("owner", "task-one"), {
    previousTask: "task-one",
    replacementTask: "task-new",
  });
  assert.equal(second.getReplacement("other", "task-one"), null);
  assert.equal(second.getReplacement("owner", "bad/id"), null);
  assert.equal(second.getReplacement("owner", "task-two"), null);
  second.claim("owner", "task-new", "agent-two", "claim-new");
  assert.equal(first.replaceOffer("owner", replacement), "duplicate");
  grants.add("owner/task-next/agent-two");
  assert.equal(
    first.replaceOffer("owner", { ...replacement, replacementTask: "task-next" }),
    "unavailable",
  );
  grants.delete("owner/task-new/agent-two");
  assert.equal(first.replaceOffer("owner", replacement), "denied");
  assert.deepEqual(first.getReplacement("owner", "task-one"), {
    previousTask: "task-one",
    replacementTask: "task-new",
  });
  assert.equal(first.list("owner").length, 2);
});

test("owner can compare confirmed per-agent workloads without revealing task content or online state", (t) => {
  const { first, second, grants } = setup(t);
  grants.add("owner/task-three/agent-one");
  grants.add("owner/task-four/agent-two");
  assert.equal(first.offer("owner", offer), "offered");
  assert.equal(first.offer("owner", { ...offer, task: "task-two", agent: "agent-two" }), "offered");
  assert.equal(first.offer("owner", { ...offer, task: "task-three" }), "offered");
  assert.equal(
    first.offer("owner", { ...offer, task: "task-four", agent: "agent-two" }),
    "offered",
  );
  assert.equal(first.claim("owner", "task-one", "agent-one", "claim-one").state, "claimed");
  assert.equal(second.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "done");
  assert.equal(first.claim("owner", "task-two", "agent-two", "claim-two").state, "claimed");
  assert.equal(first.cancel("owner", "task-four", true), "cancelled");
  grants.delete("owner/task-two/agent-two");
  assert.deepEqual(second.workloads("owner"), {
    agents: [
      {
        agent: "agent-one",
        counts: { offered: 1, claimed: 0, done: 1, cancelled: 0, needsReview: 0 },
      },
      {
        agent: "agent-two",
        counts: { offered: 0, claimed: 1, done: 0, cancelled: 1, needsReview: 1 },
      },
    ],
    cursor: "agent-two",
    hasMore: false,
  });
  assert.equal(second.workloads("other"), null);
  assert.equal(second.workloads("owner", "invalid/id"), null);
  assert.equal(first.overview("owner").counts.needsReview, 1);
  assert.deepEqual(first.workloads("owner", "agent-two"), {
    agents: [],
    cursor: "agent-two",
    hasMore: false,
  });
});

test("workload pages advance across 50 recipients without duplicates or leaking other owners", (t) => {
  const { first, second, grants } = setup(t);
  for (let i = 0; i < 55; i++) {
    const agent = "demo-" + String(i).padStart(2, "0");
    const task = "work-" + String(i).padStart(2, "0");
    grants.add(`owner/${task}/${agent}`);
    assert.equal(first.offer("owner", { ...offer, task, agent }), "offered");
  }
  const page = second.workloads("owner");
  assert.equal(page.agents.length, 50);
  assert.equal(page.cursor, "demo-49");
  assert.equal(page.hasMore, true);
  const rest = second.workloads("owner", page.cursor);
  assert.equal(rest.agents.length, 5);
  assert.equal(rest.hasMore, false);
  assert.equal(new Set([...page.agents, ...rest.agents].map((a) => a.agent)).size, 55);
  assert.deepEqual(first.overview("owner").counts, {
    offered: 55,
    claimed: 0,
    done: 0,
    cancelled: 0,
    needsReview: 0,
  });
  assert.equal(second.workloads("other"), null);
});

test("owner drill-down shows stored states and revoked grants for one agent without content", (t) => {
  const { first, second, grants } = setup(t);
  grants.add("owner/task-three/agent-one");
  grants.add("owner/task-four/agent-one");
  first.offer("owner", offer);
  first.offer("owner", { ...offer, task: "task-two", agent: "agent-two" });
  first.offer("owner", { ...offer, task: "task-three" });
  first.offer("owner", { ...offer, task: "task-four" });
  first.claim("owner", "task-one", "agent-one", "claim-one");
  first.finish("owner", "task-one", "agent-one", "claim-one", "Fertig");
  first.claim("owner", "task-three", "agent-one", "claim-three");
  grants.delete("owner/task-three/agent-one");
  grants.delete("owner/task-one/agent-one");
  assert.deepEqual(second.agentTasks("owner", "agent-one"), {
    tasks: [
      { task: "task-four", status: "offered", needsReview: false },
      { task: "task-one", status: "done", needsReview: false },
      { task: "task-three", status: "claimed", needsReview: true },
    ],
    cursor: "task-three",
    hasMore: false,
  });
  assert.deepEqual(second.agentTasks("owner", "agent-one", "claimed").tasks, [
    { task: "task-three", status: "claimed", needsReview: true },
  ]);
  assert.equal(second.agentTasks("other", "agent-one"), null);
  assert.equal(second.agentTasks("owner", "invalid/id"), null);
  assert.equal(second.agentTasks("owner", "agent-one", "unknown"), null);
  assert.equal(second.agentTasks("owner", "agent-one", "all", "invalid/id"), null);
  assert.equal(first.overview("owner").counts.needsReview, 1);
});

test("owner drill-down pages only matching agent tasks, without changing any state", (t) => {
  const { first, second, grants } = setup(t);
  for (let i = 0; i < 55; i++) {
    const task = "work-" + String(i).padStart(2, "0");
    grants.add(`owner/${task}/agent-one`);
    first.offer("owner", { ...offer, task });
  }
  first.offer("owner", { ...offer, task: "task-two", agent: "agent-two" });
  const page = second.agentTasks("owner", "agent-one", "offered");
  assert.equal(page.tasks.length, 50);
  assert.equal(page.cursor, "work-49");
  assert.equal(page.hasMore, true);
  const rest = second.agentTasks("owner", "agent-one", "offered", page.cursor);
  assert.equal(rest.tasks.length, 5);
  assert.equal(rest.hasMore, false);
  assert.equal(new Set([...page.tasks, ...rest.tasks].map((row) => row.task)).size, 55);
  assert.equal(second.agentTasks("owner", "agent-one", "done").tasks.length, 0);
  assert.equal(first.overview("owner").counts.offered, 56);
});

test("owner journal records actual transitions in order, never duplicate acknowledgments", (t) => {
  const { first, second } = setup(t);
  assert.equal(first.offer("owner", offer), "offered");
  assert.equal(first.offer("owner", offer), "duplicate");
  assert.equal(first.claim("owner", "task-one", "agent-one", "claim-one").state, "claimed");
  assert.equal(
    second.claim("owner", "task-one", "agent-one", "claim-one").state,
    "already-claimed",
  );
  assert.equal(second.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "done");
  assert.equal(first.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "duplicate");
  assert.deepEqual(second.activity("owner"), {
    events: ["offered", "claimed", "done"].map((status, i) => ({
      seq: i + 1,
      task: "task-one",
      agent: "agent-one",
      status,
    })),
    cursor: 3,
    hasMore: false,
  });
  assert.deepEqual(first.activity("owner", 3), { events: [], cursor: 3, hasMore: false });
  assert.equal(first.activity("other"), null);
  assert.equal(first.activity("owner", -1), null);
  assert.equal(first.activity("owner", 1.5), null);
});

test("failed replacement creates no events; successful replacement records both state changes", (t) => {
  const { first, second, grants } = setup(t);
  first.offer("owner", offer);
  first.offer("owner", { ...offer, task: "task-two", agent: "agent-two" });
  const replacement = {
    task: "task-one",
    expectedAgent: "agent-one",
    replacementTask: "task-two",
    replacementAgent: "agent-two",
    approved: true,
  };
  assert.equal(second.replaceOffer("owner", replacement), "conflict");
  assert.equal(first.activity("owner").events.length, 2);
  grants.add("owner/task-three/agent-two");
  const valid = { ...replacement, replacementTask: "task-three" };
  assert.equal(second.replaceOffer("owner", valid), "replaced");
  assert.equal(first.replaceOffer("owner", valid), "duplicate");
  assert.deepEqual(first.activity("owner", 2), {
    events: [
      { seq: 3, task: "task-three", agent: "agent-two", status: "offered" },
      { seq: 4, task: "task-one", agent: "agent-one", status: "cancelled" },
    ],
    cursor: 4,
    hasMore: false,
  });
});

test("journal pages are owner-local and omit all instructions, results and claim IDs", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const q = createDraftQueue(db, {
    ownerAllowed: (owner) => ["owner-one", "owner-two"].includes(owner),
    grantAllowed: () => true,
  });
  for (let i = 0; i < 55; i++) {
    q.offer("owner-one", { ...offer, task: "task-" + i });
    q.offer("owner-two", { ...offer, task: "other-" + i });
  }
  const first = q.activity("owner-one");
  const second = q.activity("owner-one", first.cursor);
  assert.equal(first.events.length, 50);
  assert.equal(first.hasMore, true);
  assert.equal(second.events.length, 5);
  assert.equal(second.cursor, 55);
  assert.equal(second.hasMore, false);
  assert.equal(q.activity("owner-two").events[0].seq, 1);
  assert.ok(
    [...first.events, ...second.events].every(
      (e) =>
        e.task.startsWith("task-") && Object.keys(e).sort().join(",") === "agent,seq,status,task",
    ),
  );
  assert.equal(q.activity("other"), null);
});

test("preexisting task state is not backfilled as fabricated activity", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`CREATE TABLE task_offers (
    owner TEXT NOT NULL, task TEXT NOT NULL, agent TEXT NOT NULL,
    instructions TEXT NOT NULL, status TEXT NOT NULL, claim_id TEXT, result TEXT,
    PRIMARY KEY(owner, task)
  );
  INSERT INTO task_offers VALUES ('owner','task-one','agent-one','Review','claimed','claim-one',NULL);`);
  const q = createDraftQueue(db, {
    ownerAllowed: (owner) => owner === "owner",
    grantAllowed: () => true,
  });
  assert.deepEqual(q.activity("owner"), { events: [], cursor: 0, hasMore: false });
  assert.equal(q.finish("owner", "task-one", "agent-one", "claim-one", "Fertig"), "done");
  assert.deepEqual(q.activity("owner").events, [
    { seq: 1, task: "task-one", agent: "agent-one", status: "done" },
  ]);
});
