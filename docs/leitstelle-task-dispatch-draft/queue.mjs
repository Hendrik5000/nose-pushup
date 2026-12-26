// Isolated SQLite acceptance prototype only. Not imported by the Alo runtime.
// Verified identities must come from the existing trusted owner/agent auth boundary.
const identifier = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const safeText = (value) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= 400 &&
  !/[\p{Cc}\p{Cf}]|:\/\/|@|\b(?:bearer|password|passwort|api[_ -]?key|secret|token)\b|[A-Za-z0-9_-]{28,}/iu.test(
    value,
  );
const valid = (...values) =>
  values.every((value) => typeof value === "string" && identifier.test(value));
export function createDraftQueue(db, { ownerAllowed, grantAllowed }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS task_offers (
      owner TEXT NOT NULL, task TEXT NOT NULL, agent TEXT NOT NULL,
      instructions TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('offered','claimed','done','cancelled')),
      claim_id TEXT, result TEXT, PRIMARY KEY(owner, task)
    );
    CREATE INDEX IF NOT EXISTS task_offers_agent_idx ON task_offers(owner,agent,task);
  `);
  const offer = (owner, { task, agent, instructions, approved }) => {
    if (
      !ownerAllowed(owner) ||
      !valid(task, agent) ||
      approved !== true ||
      !safeText(instructions) ||
      !grantAllowed(owner, task, agent)
    )
      return "denied";
    const inserted = db
      .prepare(
        `
      INSERT INTO task_offers(owner,task,agent,instructions,status) VALUES(?,?,?,?,'offered')
      ON CONFLICT(owner,task) DO NOTHING RETURNING task
    `,
      )
      .get(owner, task, agent, instructions.trim());
    if (inserted) return "offered";
    const existing = db
      .prepare("SELECT agent,instructions FROM task_offers WHERE owner=? AND task=?")
      .get(owner, task);
    return existing?.agent === agent && existing.instructions === instructions.trim()
      ? "duplicate"
      : "conflict";
  };
  const scopeAllowed = (owner, task, agent) =>
    valid(task, agent) && grantAllowed(owner, task, agent);
  const claim = (owner, task, agent, claimId) => {
    if (!scopeAllowed(owner, task, agent) || !valid(claimId)) return { state: "denied" };
    const accepted = db
      .prepare(
        `
      UPDATE task_offers SET status='claimed', claim_id=?
      WHERE owner=? AND task=? AND agent=? AND status='offered'
      RETURNING instructions
    `,
      )
      .get(claimId, owner, task, agent);
    if (accepted) return { state: "claimed", instructions: accepted.instructions };
    const existing = db
      .prepare(
        `
      SELECT status,claim_id FROM task_offers WHERE owner=? AND task=? AND agent=?
    `,
      )
      .get(owner, task, agent);
    // Duplicate acknowledgment deliberately omits task content and does not authorize rerunning it.
    if (existing?.claim_id === claimId) return { state: "already-claimed" };
    return { state: "unavailable" };
  };
  const finish = (owner, task, agent, claimId, result) => {
    if (!scopeAllowed(owner, task, agent) || !valid(claimId) || !safeText(result)) return "denied";
    const updated = db
      .prepare(
        `
      UPDATE task_offers SET status='done', result=?
      WHERE owner=? AND task=? AND agent=? AND claim_id=? AND status='claimed'
      RETURNING task
    `,
      )
      .get(result.trim(), owner, task, agent, claimId);
    if (updated) return "done";
    const existing = db
      .prepare(
        `
      SELECT result FROM task_offers WHERE owner=? AND task=? AND agent=? AND claim_id=? AND status='done'
    `,
      )
      .get(owner, task, agent, claimId);
    return existing?.result === result.trim() ? "duplicate" : "unavailable";
  };
  const cancel = (owner, task, approved) => {
    if (!ownerAllowed(owner) || !valid(task) || approved !== true) return "denied";
    const updated = db
      .prepare(
        `
      UPDATE task_offers SET status='cancelled'
      WHERE owner=? AND task=? AND status='offered'
      RETURNING task
    `,
      )
      .get(owner, task);
    if (updated) return "cancelled";
    const existing = db
      .prepare("SELECT status FROM task_offers WHERE owner=? AND task=?")
      .get(owner, task);
    if (existing?.status === "cancelled") return "duplicate";
    return "unavailable";
  };
  const list = (owner) =>
    ownerAllowed(owner)
      ? db
          .prepare("SELECT task,agent,status,result FROM task_offers WHERE owner=? ORDER BY task")
          .all(owner)
          .map((row) => ({ ...row }))
      : null;
  // Read-only discovery for a verified agent: no instructions, results or claim IDs.
  // This prototype receives owner/agent exclusively from a trusted identity boundary.
  // The exact task-specific grant is checked on every returned row.
  const discover = (owner, agent, after = null) => {
    if (!valid(owner, agent) || (after !== null && !valid(after))) return { state: "denied" };
    const rows = db
      .prepare(
        `SELECT task,status FROM task_offers
         WHERE owner=? AND agent=? AND task>? AND status IN ('offered','claimed','done')
         ORDER BY task`,
      )
      .iterate(owner, agent, after ?? "");
    const tasks = [];
    for (const row of rows) {
      if (!grantAllowed(owner, row.task, agent)) continue;
      if (tasks.length === 50)
        return { state: "ok", tasks, cursor: tasks.at(-1).task, hasMore: true };
      tasks.push({ task: row.task, status: row.status });
    }
    return { state: "ok", tasks, cursor: tasks.at(-1)?.task ?? after, hasMore: false };
  };
  // Owner-only reconciliation view. A stored claim is not proof of ongoing activity.
  // Never expose credentials, task content or claim IDs in overview summaries.
  const overview = (owner) => {
    if (!ownerAllowed(owner)) return null;
    const counts = { offered: 0, claimed: 0, done: 0, cancelled: 0, needsReview: 0 };
    const needsReview = [];
    for (const row of db
      .prepare("SELECT task,agent,status FROM task_offers WHERE owner=? ORDER BY task")
      .iterate(owner)) {
      counts[row.status]++;
      if (
        (row.status === "offered" || row.status === "claimed") &&
        !grantAllowed(owner, row.task, row.agent)
      ) {
        counts.needsReview++;
        needsReview.push({ task: row.task, agent: row.agent, status: row.status });
      }
    }
    return { counts, needsReview };
  };
  return { offer, claim, finish, cancel, list, discover, overview };
}
