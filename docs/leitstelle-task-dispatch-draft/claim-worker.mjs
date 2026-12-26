import { parentPort, workerData } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
import { createDraftQueue } from "./queue.mjs";

const { file, gate, claimId } = workerData;
const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout=2000");
const queue = createDraftQueue(db, {
  ownerAllowed: () => false,
  grantAllowed: (owner, task, agent) =>
    owner === "owner" && task === "task-one" && agent === "agent-one",
});
const view = new Int32Array(gate);
parentPort.postMessage({ ready: true });
Atomics.wait(view, 0, 0);
try {
  parentPort.postMessage({
    result: queue.claim("owner", "task-one", "agent-one", claimId),
  });
} finally {
  db.close();
}
