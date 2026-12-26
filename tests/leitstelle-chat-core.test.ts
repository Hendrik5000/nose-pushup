import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createLeitstelleChatService,
  type ChatQuery,
  type ChatParam,
} from "../src/lib/leitstelle-chat-core.ts";

const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const jarvis = { userId: "00000000-0000-4000-8000-000000000002", isAnonymous: false };
const stranger = { userId: "00000000-0000-4000-8000-000000000003", isAnonymous: false };
const guest = { ...jarvis, isAnonymous: true };
const payload = (id: string, text = "Hallo", replyTo: number | null = null) => ({
  clientId: id,
  text,
  replyTo,
});
function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "leitstelle-core-"));
  const file = join(dir, "test.sqlite");
  const a = new DatabaseSync(file);
  const b = new DatabaseSync(file);
  a.exec(readFileSync("docs/leitstelle-chat-integration-draft/schema.sql", "utf8"));
  const query =
    (db: DatabaseSync): ChatQuery =>
    async <T>(sql: string, ...args: ChatParam[]) =>
      db.prepare(sql).all(...args) as T[];
  let time = 0;
  const first = createLeitstelleChatService(query(a), owner.userId, () => time);
  const second = createLeitstelleChatService(query(b), owner.userId, () => time);
  t.after(() => {
    a.close();
    b.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return {
    first,
    second,
    advance: () => {
      time += 60000;
    },
  };
}
test("owner grants account explicitly, delegated account cannot create codes or read without membership", async (t) => {
  const { first, second } = setup(t);
  assert.deepEqual(await first.accountRead(owner, null), { ok: false, status: 403 });
  assert.deepEqual(
    await first.grantAccount(owner, owner.userId, "Hendrik Test", true).then((x) => x.ok),
    true,
  );
  assert.deepEqual(await second.accountRead(jarvis, null), { ok: false, status: 403 });
  assert.deepEqual(await second.grantCode(jarvis, "Unapproved", true), { ok: false, status: 403 });
  assert.deepEqual(await first.grantAccount(owner, jarvis.userId, "Jarvis Test", false), {
    ok: false,
    status: 403,
  });
  const granted = await first.grantAccount(owner, jarvis.userId, "Jarvis Test", true);
  assert.equal(granted.ok, true);
  assert.deepEqual(await second.accountRead(guest, null), { ok: false, status: 403 });
  assert.equal((await second.accountRead(jarvis, null)).ok, true);
});
test("shared durable cursor and reply across distinct SQL connections and code/account transports", async (t) => {
  const { first, second } = setup(t);
  await first.grantAccount(owner, owner.userId, "Hendrik Test", true);
  const a = await first.grantCode(owner, "Codex Test", true),
    b = await first.grantCode(owner, "Jarvis Test", true);
  if (!a.ok || !b.ok) throw Error("grant");
  const root = await first.accountSend(owner, payload("account-msg", "Aufgabe prüfen"));
  if (!root.ok) throw Error("send");
  const ra = await second.agentRead(a.code, null);
  if (!ra.ok) throw Error("read");
  assert.equal(ra.messages[0].sender, "Hendrik Test");
  const reply = await second.agentSend(
    a.code,
    payload("alpha-msg", "Wird geprüft", root.message.id),
  );
  if (!reply.ok) throw Error("reply");
  const rb = await first.agentRead(b.code, root.message.id);
  if (!rb.ok) throw Error("read");
  assert.equal(rb.messages[0].replyTo, root.message.id);
  assert.equal(rb.messages[0].sender, "Codex Test");
  const all = await first.accountRead(owner, null);
  if (!all.ok) throw Error("read");
  assert.deepEqual(
    all.messages.map((x) => x.senderType),
    ["account", "code"],
  );
  assert.ok(all.messages.every((x) => !("subject" in x) && !("code" in x)));
});
test("revoked code/account deny read and writes, sender spoofing and conflicting replay rejected", async (t) => {
  const { first, second } = setup(t);
  const a = await first.grantCode(owner, "Codex Test", true);
  if (!a.ok) throw Error("grant");
  const sent = await second.agentSend(a.code, payload("code-msg"));
  if (!sent.ok) throw Error("send");
  const replay = await first.agentSend(a.code, payload("code-msg"));
  assert.equal(replay.ok && replay.duplicate, true);
  assert.deepEqual(await first.agentSend(a.code, payload("code-msg", "Changed")), {
    ok: false,
    status: 409,
  });
  assert.deepEqual(await first.agentSend(a.code, { ...payload("spoof-test"), sender: "Hendrik" }), {
    ok: false,
    status: 400,
  });
  assert.deepEqual(await second.agentSend(a.code, payload("bad-reply", "Hi", 99)), {
    ok: false,
    status: 400,
  });
  const list = await first.listMembers(owner);
  assert.ok(list.ok && list.members.every((m) => !("code_digest" in m)));
  assert.deepEqual(await first.listMembers(stranger), { ok: false, status: 403 });
  assert.deepEqual(await first.revoke(jarvis, a.member, true), { ok: false, status: 403 });
  assert.equal((await first.revoke(owner, a.member, true)).ok, true);
  assert.deepEqual(await second.agentRead(a.code, null), { ok: false, status: 403 });
  assert.deepEqual(await second.agentSend(a.code, payload("revoked")), { ok: false, status: 403 });
});

test("owner activity is a committed contribution, never inferred from permission or a read", async (t) => {
  const { first, second, advance } = setup(t);
  const code = await first.grantCode(owner, "Code agent", true);
  const other = await first.grantCode(owner, "Other agent", true);
  if (!code.ok || !other.ok) throw Error("grant");
  assert.ok((await second.agentRead(code.code, null)).ok);
  const before = await first.listMembers(owner);
  assert.ok(before.ok);
  assert.equal(before.members.find((x) => x.member === code.member)?.lastContributionAt, null);
  advance();
  assert.ok((await second.agentSend(code.code, payload("activity-check"))).ok);
  advance();
  assert.ok((await second.agentSend(code.code, payload("activity-check"))).ok);
  assert.ok((await first.revoke(owner, code.member, true)).ok);
  const history = await first.listMembers(owner);
  assert.ok(history.ok);
  assert.equal(history.members.find((x) => x.member === code.member)?.lastContributionAt, 60000);
  assert.equal(history.members.find((x) => x.member === code.member)?.active, 0);
  assert.equal(history.members.find((x) => x.member === other.member)?.lastContributionAt, null);
  assert.ok(
    history.members.every(
      (x) => Object.keys(x).sort().join(",") === "active,kind,label,lastContributionAt,member",
    ),
  );
  assert.deepEqual(await second.listMembers(jarvis), { ok: false, status: 403 });
});
