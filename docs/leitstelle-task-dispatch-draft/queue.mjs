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
    CREATE TABLE IF NOT EXISTS task_replacements (
      owner TEXT NOT NULL, previous_task TEXT NOT NULL, replacement_task TEXT NOT NULL,
      PRIMARY KEY(owner, previous_task), UNIQUE(owner, replacement_task),
      CHECK(previous_task <> replacement_task)
    );
    CREATE TABLE IF NOT EXISTS task_state_events (
      owner TEXT NOT NULL, seq INTEGER NOT NULL, task TEXT NOT NULL,
      agent TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('offered','claimed','done','cancelled')),
      PRIMARY KEY(owner, seq), UNIQUE(owner, task, status)
    );
    CREATE TRIGGER IF NOT EXISTS task_state_insert AFTER INSERT ON task_offers
    BEGIN
      INSERT INTO task_state_events(owner,seq,task,agent,status)
      SELECT NEW.owner, COALESCE(MAX(seq),0)+1, NEW.task, NEW.agent, NEW.status
      FROM task_state_events WHERE owner=NEW.owner;
    END;
    CREATE TRIGGER IF NOT EXISTS task_state_update AFTER UPDATE OF status ON task_offers
    WHEN OLD.status <> NEW.status
    BEGIN
      INSERT INTO task_state_events(owner,seq,task,agent,status)
      SELECT NEW.owner, COALESCE(MAX(seq),0)+1, NEW.task, NEW.agent, NEW.status
      FROM task_state_events WHERE owner=NEW.owner;
    END;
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
  // Explicit replacement of an unclaimed offer, never an automatic retry.
  // New task ID + exact grant avoid stale clients claiming an old assignment.
  // Approval must cover the replacement recipient and the unchanged instructions.
  const replaceOffer = (
    owner,
    { task, expectedAgent, replacementTask, replacementAgent, approved },
  ) => {
    if (
      !ownerAllowed(owner) ||
      !valid(task, expectedAgent, replacementTask, replacementAgent) ||
      task === replacementTask ||
      expectedAgent === replacementAgent ||
      approved !== true ||
      !grantAllowed(owner, replacementTask, replacementAgent)
    )
      return "denied";
    db.exec("BEGIN IMMEDIATE");
    try {
      const current = db
        .prepare("SELECT agent,instructions,status FROM task_offers WHERE owner=? AND task=?")
        .get(owner, task);
      if (current?.agent !== expectedAgent || current.status !== "offered") {
        // Exact acknowledged replacement replay returns no content and never reruns.
        const replay =
          current?.agent === expectedAgent &&
          current.status === "cancelled" &&
          db
            .prepare(
              `SELECT 1 FROM task_replacements r JOIN task_offers o
            ON o.owner=r.owner AND o.task=r.replacement_task
            WHERE r.owner=? AND r.previous_task=? AND r.replacement_task=? AND o.agent=?`,
            )
            .get(owner, task, replacementTask, replacementAgent);
        db.exec("ROLLBACK");
        return replay ? "duplicate" : "unavailable";
      }
      const created = db
        .prepare(
          `INSERT INTO task_offers(owner,task,agent,instructions,status)
          VALUES(?,?,?,?,'offered') ON CONFLICT(owner,task) DO NOTHING RETURNING task`,
        )
        .get(owner, replacementTask, replacementAgent, current.instructions);
      if (!created) {
        db.exec("ROLLBACK");
        return "conflict";
      }
      const cancelled = db
        .prepare(
          `UPDATE task_offers SET status='cancelled'
          WHERE owner=? AND task=? AND agent=? AND status='offered' RETURNING task`,
        )
        .get(owner, task, expectedAgent);
      if (!cancelled) {
        db.exec("ROLLBACK");
        return "unavailable";
      }
      db.prepare(
        `INSERT INTO task_replacements(owner,previous_task,replacement_task) VALUES(?,?,?)`,
      ).run(owner, task, replacementTask);
      db.exec("COMMIT");
      return "replaced";
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
  };
  // Private owner reconciliation: one exact reference lookup, no content or claim keys.
  const getReplacement = (owner, previousTask) => {
    if (!ownerAllowed(owner) || !valid(previousTask)) return null;
    const row = db
      .prepare(
        `SELECT previous_task AS previousTask, replacement_task AS replacementTask
      FROM task_replacements WHERE owner=? AND previous_task=?`,
      )
      .get(owner, previousTask);
    return row ? { ...row } : null;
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
  // Private owner workload summary (not agent presence or a claim to be working).
  // Page by distinct recorded recipients, never include content or claim keys.
  const workloads = (owner, after = null) => {
    if (!ownerAllowed(owner) || (after !== null && !valid(after))) return null;
    const recipients = db
      .prepare(
        "SELECT DISTINCT agent FROM task_offers WHERE owner=? AND agent>? ORDER BY agent LIMIT 51",
      )
      .all(owner, after ?? "");
    const hasMore = recipients.length > 50;
    const agents = recipients.slice(0, 50).map(({ agent }) => {
      const counts = { offered: 0, claimed: 0, done: 0, cancelled: 0, needsReview: 0 };
      for (const row of db
        .prepare("SELECT task,status FROM task_offers WHERE owner=? AND agent=?")
        .iterate(owner, agent)) {
        counts[row.status]++;
        if (
          (row.status === "offered" || row.status === "claimed") &&
          !grantAllowed(owner, row.task, agent)
        )
          counts.needsReview++;
      }
      return { agent, counts };
    });
    return { agents, cursor: agents.at(-1)?.agent ?? after, hasMore };
  };
  // Owner-only drill-down from the workload overview. Read at most 50 records,
  // with an explicit optional state filter. No content or claim credentials.
  const agentTasks = (owner, agent, status = "all", after = null) => {
    if (
      !ownerAllowed(owner) ||
      !valid(agent) ||
      !["all", "offered", "claimed", "done", "cancelled"].includes(status) ||
      (after !== null && !valid(after))
    )
      return null;
    const rows = db
      .prepare(
        `SELECT task,status FROM task_offers
         WHERE owner=? AND agent=? AND task>? AND (?='all' OR status=?)
         ORDER BY task LIMIT 51`,
      )
      .all(owner, agent, after ?? "", status, status);
    const tasks = rows.slice(0, 50).map((row) => ({
      task: row.task,
      status: row.status,
      needsReview:
        (row.status === "offered" || row.status === "claimed") &&
        !grantAllowed(owner, row.task, agent),
    }));
    return { tasks, cursor: tasks.at(-1)?.task ?? after, hasMore: rows.length > 50 };
  };
  // Owner-only chronological status journal. Sequence values are owner-local,
  // and are inserted atomically with the observed state transition.
  // Existing offers before this journal was installed are not backfilled.
  const activity = (owner, after = 0) => {
    if (!ownerAllowed(owner) || !Number.isSafeInteger(after) || after < 0) return null;
    const rows = db
      .prepare(
        `SELECT seq,task,agent,status FROM task_state_events
         WHERE owner=? AND seq>? ORDER BY seq LIMIT 51`,
      )
      .all(owner, after);
    const events = rows.slice(0, 50).map((row) => ({ ...row }));
    return {
      events,
      cursor: events.at(-1)?.seq ?? after,
      hasMore: rows.length > 50,
    };
  };
  return {
    offer,
    claim,
    finish,
    cancel,
    replaceOffer,
    getReplacement,
    list,
    discover,
    overview,
    workloads,
    agentTasks,
    activity,
  };
}
