import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { withCloudChat, type ChatStoreCall } from "../src/lib/leitstelle-chat-cloud.server.ts";
import {
  accountChatWith,
  handleLeitstelleAgentWith,
  leitstelleChatRunner,
} from "../src/lib/leitstelle-chat-transport.server.ts";

const owner = { userId: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const other = { userId: "00000000-0000-4000-8000-000000000002", isAnonymous: false };
const migration = readFileSync("supabase/migrations/20261227200000_leitstelle_chat.sql", "utf8");

test("missing migration, missing key and malformed storage answers all fail closed", async () => {
  const failing: ChatStoreCall = async () => {
    throw new Error("PGRST202");
  };
  const work = async () => assert.fail("must not run");
  assert.deepEqual(await withCloudChat(owner.userId, work, failing), { ok: false, status: 503 });
  assert.deepEqual(await withCloudChat(owner.userId, work, async () => null), {
    ok: false,
    status: 503,
  });
});

test("a configured local test mode never falls through to the app database", async () => {
  const run = leitstelleChatRunner(
    { mode: "local-isolated-test", environment: "production", path: undefined },
    owner.userId,
  );
  assert.deepEqual(await run(async () => assert.fail("must not run")), { ok: false, status: 503 });
});

test("the migration keeps every table closed and exposes one server-only function", () => {
  for (const table of ["members", "messages", "limits"])
    assert.match(
      migration,
      new RegExp(`ALTER TABLE public\\.leitstelle_chat_${table} ENABLE ROW LEVEL SECURITY`),
    );
  assert.match(migration, /REVOKE ALL ON public\.leitstelle_chat_members[\s\S]*?service_role;/);
  assert.doesNotMatch(migration, /CREATE POLICY|DROP |GRANT [^E]/);
  assert.deepEqual(migration.match(/GRANT .*/g), [
    "GRANT EXECUTE ON FUNCTION public.leitstelle_chat_store(text, jsonb) TO service_role;",
  ]);
});

// Runs against a disposable Postgres with the migration applied, e.g.
// ALO_TEST_CHAT_PG="postgresql://postgres@127.0.0.1:5499/postgres". Never point it at a real one.
const pg = process.env.ALO_TEST_CHAT_PG;
const local = pg !== undefined && ["127.0.0.1", "localhost"].includes(new URL(pg).hostname);
const run = promisify(execFile);
async function sql(role: string, statement: string) {
  const { stdout } = await run("psql", [
    pg!,
    "-qAtX",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    `SET ROLE ${role}; ${statement}`,
  ]);
  return stdout.trim();
}
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const call: ChatStoreCall = async (op, args) =>
  JSON.parse(
    await sql(
      "service_role",
      `SELECT public.leitstelle_chat_store(${literal(op)}, ${literal(JSON.stringify(args))}::jsonb)`,
    ),
  );

test(
  "Postgres: account and agent share one history with limits and revocation",
  {
    skip: !local,
  },
  async () => {
    assert.equal(
      await sql("postgres", "SELECT EXISTS(SELECT 1 FROM public.leitstelle_chat_members)"),
      "f",
      "Only run the integration test in an empty disposable database",
    );
    const runner = <T>(work: Parameters<typeof withCloudChat<T>>[1]) =>
      withCloudChat(owner.userId, work, call);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const act = (who: typeof owner, input: unknown) => accountChatWith(runner, who, input) as any;
    const agent = (code: string, body?: object, search = "") =>
      handleLeitstelleAgentWith(
        new Request("https://alo.invalid/api/leitstelle/chat" + search, {
          method: body ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + code,
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        runner,
      );

    assert.equal((await act(owner, { action: "read", after: null })).status, 403);
    const self = {
      action: "grantAccount",
      subject: owner.userId,
      label: "Hendrik",
      approved: true,
    };
    assert.equal((await act(other, self)).status, 403);
    assert.equal((await act(owner, self)).ok, true);
    assert.equal((await act(owner, self)).status, 409);
    assert.deepEqual(await act(owner, { action: "read", after: null }), {
      ok: true,
      messages: [],
      cursor: 0,
      hasMore: false,
    });

    const chatgpt = await act(owner, { action: "grantCode", label: "ChatGPT", approved: true });
    const claude = await act(owner, { action: "grantCode", label: "Claude Code", approved: true });
    assert.equal((await agent("A".repeat(43))).status, 403);
    assert.equal(
      (await (await agent(claude.code, undefined, "?status=1")).json()).identity.label,
      "Claude Code",
    );

    const first = await act(owner, {
      action: "send",
      clientId: "first-msg",
      text: "  Bitte 'prüfen'; \\ \"ok\"\nZeile 2 ",
      replyTo: null,
    });
    assert.equal(first.message.text, "Bitte 'prüfen'; \\ \"ok\"\nZeile 2");
    const body = { clientId: "answer-1", text: "Geprüft", replyTo: first.message.id };
    assert.equal((await agent(claude.code, body)).status, 201);
    const repeated = await agent(claude.code, body);
    assert.deepEqual([repeated.status, (await repeated.json()).duplicate], [200, true]);
    assert.equal((await agent(claude.code, { ...body, text: "Anders" })).status, 409);
    assert.equal(
      (await agent(claude.code, { ...body, clientId: "x-1", replyTo: 9999 })).status,
      400,
    );

    // More than one page, written at the same time by another agent.
    const answers = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        agent(chatgpt.code, { clientId: `bulk-${i}`, text: `Nachricht ${i}`, replyTo: null }),
      ),
    );
    assert.ok(answers.every((r) => r.status === 201 || r.status === 429));
    await sql(
      "postgres",
      `INSERT INTO public.leitstelle_chat_messages(member,sender,kind,client_id,body,created)
     SELECT ${literal(chatgpt.member)}, 'ChatGPT', 'code', 'fill-' || g, 'Füllung', 1 FROM generate_series(1,60) g`,
    );
    const page = await act(owner, { action: "read", after: 0 });
    assert.deepEqual([page.messages.length, page.hasMore], [50, true]);
    assert.equal(page.messages[0].id, first.message.id);
    const rest = await act(owner, { action: "read", after: page.cursor });
    assert.equal(rest.hasMore, false);
    const latest = await act(owner, { action: "read", after: null });
    assert.equal(latest.messages.length, 50);
    assert.equal(latest.cursor, rest.cursor);

    // 30 messages per minute and member.
    await sql(
      "postgres",
      `INSERT INTO public.leitstelle_chat_limits VALUES (${literal(claude.member)}, ${Math.floor(Date.now() / 60000)}, 30)
       ON CONFLICT (member) DO UPDATE SET minute = excluded.minute, n = 30`,
    );
    assert.equal((await agent(claude.code, { ...body, clientId: "too-many" })).status, 429);

    const members = await act(owner, { action: "members" });
    assert.deepEqual(
      members.members.map((m: { label: string; active: number }) => [m.label, m.active]),
      [
        ["ChatGPT", 1],
        ["Claude Code", 1],
        ["Hendrik", 1],
      ],
    );
    assert.equal(
      (await act(owner, { action: "revoke", member: claude.member, approved: true })).ok,
      true,
    );
    assert.equal((await agent(claude.code)).status, 403);
    assert.equal((await agent(claude.code, body)).status, 403);
    assert.doesNotMatch(
      await sql("postgres", "SELECT * FROM public.leitstelle_chat_members"),
      new RegExp(claude.code),
    );
  },
);

test(
  "Postgres: browser roles reach neither the tables nor the function",
  { skip: !local },
  async () => {
    for (const role of ["anon", "authenticated"])
      for (const statement of [
        "SELECT * FROM public.leitstelle_chat_messages",
        "SELECT * FROM public.leitstelle_chat_members",
        "SELECT public.leitstelle_chat_store('ready')",
      ])
        await assert.rejects(sql(role, statement), /permission denied/);
    await assert.rejects(
      sql("service_role", "SELECT * FROM public.leitstelle_chat_members"),
      /permission denied/,
    );
  },
);
