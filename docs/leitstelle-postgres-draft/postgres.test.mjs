import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { withPostgresChat } from "./adapter.ts";

const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const agent = { userId: "00000000-0000-4000-8000-000000000002", isAnonymous: false };
const config = {
  mode: "postgres-isolated-test",
  environment: "test",
  databaseIdentity: "alo-leitstelle-isolated-synthetic",
};
const payload = (clientId, text, replyTo = null) => ({ clientId, text, replyTo });
async function setup(t) {
  const db = new PGlite();
  await db.exec(
    "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;",
  );
  await db.exec(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
  t.after(() => db.close());
  const connection = {
    transaction: (work) =>
      db.transaction(async (tx) => {
        await tx.exec("SET LOCAL ROLE leitstelle_chat_test_backend");
        return work(tx);
      }),
  };
  return {
    db,
    connection,
    call: (work) => withPostgresChat(config, connection, owner.userId, work, () => 1000),
  };
}
test("roles have no direct private schema access, including broad service role without grant", async (t) => {
  const { db } = await setup(t);
  for (const role of ["anon", "authenticated", "service_role"]) {
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.exec("SET LOCAL ROLE " + role);
        await tx.query("SELECT code_digest FROM leitstelle_chat_test.leitstelle_chat_members");
      }),
      /permission denied/,
    );
  }
  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE leitstelle_chat_test_backend");
    assert.equal(
      (await tx.query("SELECT COUNT(*) AS n FROM leitstelle_chat_test.leitstelle_chat_messages"))
        .rows[0].n,
      0,
    );
  });
});
test("shared postgres timeline, account + code replies, revoke and replay", async (t) => {
  const { call } = await setup(t);
  assert.equal((await call((s) => s.grantCode(agent, "Bad", true))).status, 403);
  assert.ok((await call((s) => s.grantAccount(owner, owner.userId, "Owner test", true))).ok);
  const a = await call((s) => s.grantCode(owner, "Agent A", true));
  const b = await call((s) => s.grantCode(owner, "Agent B", true));
  assert.ok(a.ok && b.ok);
  const first = await call((s) => s.accountSend(owner, payload("owner-msg", "Hallo")));
  assert.ok(first.ok, JSON.stringify(first));
  const read = await call((s) => s.agentRead(a.code, null));
  assert.equal(read.messages[0].id, first.message.id);
  const answer = await call((s) =>
    s.agentSend(a.code, payload("reply-one", "Geprüft", first.message.id)),
  );
  assert.ok(answer.ok, JSON.stringify(answer));
  const next = await call((s) =>
    s.agentSend(b.code, payload("reply-two", "Danke", answer.message.id)),
  );
  assert.ok(next.ok, JSON.stringify(next));
  assert.equal(
    (await call((s) => s.agentSend(a.code, payload("reply-one", "Geprüft", first.message.id))))
      .duplicate,
    true,
  );
  assert.equal(
    (await call((s) => s.agentSend(a.code, payload("reply-one", "Falsch", first.message.id))))
      .status,
    409,
  );
  const timeline = await call((s) => s.accountRead(owner, null));
  assert.deepEqual(
    timeline.messages.map((m) => [m.sender, m.replyTo]),
    [
      ["Owner test", null],
      ["Agent A", first.message.id],
      ["Agent B", answer.message.id],
    ],
  );
  assert.ok((await call((s) => s.revoke(owner, a.member, true))).ok);
  assert.equal((await call((s) => s.agentRead(a.code, null))).status, 403);
  assert.equal((await call((s) => s.agentSend(a.code, payload("revoked-msg", "No")))).status, 403);
});
test("wrong role, production mode and absent explicit test identity fail closed", async (t) => {
  const { db, connection } = await setup(t);
  for (const change of [
    { environment: "production" },
    { databaseIdentity: "unknown" },
    { mode: "" },
  ]) {
    assert.equal(
      (
        await withPostgresChat({ ...config, ...change }, connection, owner.userId, (s) =>
          s.accountRead(owner, null),
        )
      ).status,
      503,
    );
  }
  assert.equal(
    (await withPostgresChat(config, db, owner.userId, (s) => s.accountRead(owner, null))).status,
    503,
  );
});
test("database identity, immutable messages and canonical sender enforced by database", async (t) => {
  const { db, call } = await setup(t);
  const a = await call((s) => s.grantCode(owner, "Agent", true));
  assert.ok(a.ok);
  const first = await call((s) => s.agentSend(a.code, payload("first-msg", "Hallo")));
  assert.ok(first.ok);
  const backend = (work) =>
    db.transaction(async (tx) => {
      await tx.exec("SET LOCAL ROLE leitstelle_chat_test_backend");
      return work(tx);
    });
  await assert.rejects(
    backend((tx) =>
      tx.query("UPDATE leitstelle_chat_test.leitstelle_chat_messages SET body='falsch'"),
    ),
    /permission denied/,
  );
  await assert.rejects(
    backend((tx) => tx.query("DELETE FROM leitstelle_chat_test.leitstelle_chat_messages")),
    /permission denied/,
  );
  await assert.rejects(
    backend((tx) => tx.query("DELETE FROM leitstelle_chat_test.test_identity")),
    /permission denied/,
  );
  await assert.rejects(
    backend((tx) =>
      tx.query(
        "INSERT INTO leitstelle_chat_test.leitstelle_chat_messages(member,sender,kind,client_id,body,created) VALUES($1,'Spoof','code','false-msg','Hi',1)",
        [a.member],
      ),
    ),
    /row-level security/,
  );
  await assert.rejects(
    backend((tx) =>
      tx.query(
        "INSERT INTO leitstelle_chat_test.leitstelle_chat_members(member,label,kind,active) VALUES('invalid','Invalid','code',1)",
      ),
    ),
    /check constraint/,
  );
  await db.exec("TRUNCATE TABLE leitstelle_chat_test.test_identity");
  assert.equal((await call((s) => s.agentRead(a.code, null))).status, 503);
});
test("pagination preserves ordered cursors and duplicate retries across postgres transactions", async (t) => {
  const { call } = await setup(t);
  const a = await call((s) => s.grantCode(owner, "Agent A", true));
  const b = await call((s) => s.grantCode(owner, "Agent B", true));
  assert.ok(a.ok && b.ok);
  for (let i = 0; i < 60; i++) {
    const code = i % 2 ? a.code : b.code;
    const sent = await call((s) => s.agentSend(code, payload("msg-" + i, "Test " + i)));
    assert.ok(sent.ok);
  }
  const first = await call((s) => s.agentRead(a.code, 0));
  assert.equal(first.messages.length, 50);
  assert.equal(first.hasMore, true);
  const second = await call((s) => s.agentRead(b.code, first.cursor));
  assert.equal(second.messages.length, 10);
  assert.equal(second.hasMore, false);
  assert.equal(new Set([...first.messages, ...second.messages].map((m) => m.id)).size, 60);
  assert.equal(
    (await call((s) => s.agentSend(a.code, payload("rate-over", "Too many")))).status,
    429,
  );
});
test("persistent postgres data survives close and reopen across independent engine lifetimes", async (t) => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "alo-pg-chat-"));
  let db;
  try {
    db = new PGlite(dir);
    await db.exec(
      "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;",
    );
    await db.exec(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
    const call = (work) =>
      withPostgresChat(
        config,
        {
          transaction: (fn) =>
            db.transaction(async (tx) => {
              await tx.exec("SET LOCAL ROLE leitstelle_chat_test_backend");
              return fn(tx);
            }),
        },
        owner.userId,
        work,
        () => 1000,
      );
    assert.ok((await call((s) => s.grantAccount(owner, owner.userId, "Owner test", true))).ok);
    const agentCode = await call((s) => s.grantCode(owner, "Agent", true));
    assert.ok(agentCode.ok);
    const message = await call((s) =>
      s.agentSend(agentCode.code, payload("persist-msg", "Dauerhaft")),
    );
    assert.ok(message.ok);
    await db.close();
    db = new PGlite(dir);
    const restored = await call((s) => s.accountRead(owner, null));
    assert.ok(restored.ok);
    assert.equal(restored.messages[0].text, "Dauerhaft");
    assert.equal(
      (await call((s) => s.agentRead(agentCode.code, null))).messages[0].id,
      message.message.id,
    );
  } finally {
    await db?.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("owner activity is an actual committed contribution on PostgreSQL", async (t) => {
  const { call } = await setup(t);
  const a = await call((s) => s.grantCode(owner, "Code test", true));
  const b = await call((s) => s.grantCode(owner, "Unused test", true));
  assert.ok(a.ok && b.ok);
  assert.ok((await call((s) => s.agentRead(a.code, null))).ok);
  const before = await call((s) => s.listMembers(owner));
  assert.equal(before.members.find((x) => x.member === a.member).lastContributionAt, null);
  assert.ok((await call((s) => s.agentSend(a.code, payload("activity-new", "Test")))).ok);
  assert.ok((await call((s) => s.revoke(owner, a.member, true))).ok);
  const after = await call((s) => s.listMembers(owner));
  assert.equal(after.members.find((x) => x.member === a.member).lastContributionAt, 1000);
  assert.equal(after.members.find((x) => x.member === a.member).active, 0);
  assert.equal(after.members.find((x) => x.member === b.member).lastContributionAt, null);
  assert.ok(
    after.members.every(
      (x) => Object.keys(x).sort().join(",") === "active,kind,label,lastContributionAt,member",
    ),
  );
});
