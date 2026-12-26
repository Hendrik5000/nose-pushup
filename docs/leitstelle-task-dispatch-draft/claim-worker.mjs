import { parentPort, workerData } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
import { createDraftQueue } from "./queue.mjs";

const { file, gate, claimId, replacement } = workerData;
const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout=2000");
const queue = createDraftQueue(db, {
  ownerAllowed: (owner) => Boolean(replacement) && owner === "owner",
  grantAllowed: (owner, task, agent) =>
    owner === "owner" &&
    ((task === "task-one" && agent === "agent-one") ||
      (Boolean(replacement) && task === "task-new" && agent === "agent-two")),
});
const view = new Int32Array(gate);
parentPort.postMessage({ ready: true });
Atomics.wait(view, 0, 0);
try {
  parentPort.postMessage({
    result: replacement
      ? queue.replaceOffer("owner", replacement)
      : queue.claim("owner", "task-one", "agent-one", claimId),
  });
} finally {
  db.close();
}
