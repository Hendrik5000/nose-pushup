// Isolated SQLite fixture: not part of any deployed server or migration.
// Owner identity passed to issue/revoke must be independently verified by the caller.
import { createHash, randomBytes, randomUUID } from "node:crypto";
const identifier = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const valid = (value) => typeof value === "string" && identifier.test(value);
const digest = (code) => createHash("sha256").update(code).digest("hex");

export function createTaskCodeStore(db, ownerAllowed) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS task_test_codes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, agent TEXT NOT NULL,
      digest TEXT NOT NULL UNIQUE, revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_task_code_per_agent
      ON task_test_codes(owner,agent) WHERE revoked=0;
  `);
  const issue = (owner, agent, approved) => {
    if (!valid(owner) || !valid(agent) || approved !== true || !ownerAllowed(owner)) return null;
    const id = randomUUID();
    const code = randomBytes(32).toString("base64url");
    const inserted = db
      .prepare(
        `
      INSERT INTO task_test_codes(id,owner,agent,digest) VALUES(?,?,?,?)
      ON CONFLICT DO NOTHING RETURNING id
    `,
      )
      .get(id, owner, agent, digest(code));
    // The secret exists only in the initial response; no plaintext is stored or recoverable here.
    // Replacing an active credential requires explicit revocation first.
    return inserted ? { id, code } : null;
  };
  const authenticate = (code) => {
    if (typeof code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code)) return null;
    const row = db
      .prepare(
        `
      SELECT owner,agent FROM task_test_codes WHERE digest=? AND revoked=0
    `,
      )
      .get(digest(code));
    if (!row || !ownerAllowed(row.owner)) return null;
    return { owner: row.owner, agent: row.agent };
  };
  const revoke = (owner, id, approved) => {
    if (!valid(owner) || !valid(id) || approved !== true || !ownerAllowed(owner)) return false;
    return Boolean(
      db
        .prepare(
          `
      UPDATE task_test_codes SET revoked=1 WHERE owner=? AND id=? AND revoked=0 RETURNING id
    `,
        )
        .get(owner, id),
    );
  };
  return { issue, authenticate, revoke };
}
