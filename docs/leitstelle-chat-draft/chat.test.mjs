import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createChat } from "./chat.mjs";
import { exchange } from "./client.mjs";

const owner = { id: "00000000-0000-4000-8000-000000000001", isAnonymous: false };
const other = { id: "00000000-0000-4000-8000-000000000002", isAnonymous: false };
const guest = { id: "00000000-0000-4000-8000-000000000003", isAnonymous: true };
const origin = "https://alo-web.lovable.app";
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let time = 0;
  const sessions = new Map([
    ["session-owner", owner],
    ["session-other", other],
    ["session-guest", guest],
  ]);
  const chat = createChat(db, {
    ownerId: owner.id,
    appOrigin: origin,
    verifyAccount: async (req) => sessions.get(req.headers.get("cookie")),
    now: () => time,
  });
  chat.add(owner, { kind: "account", subject: owner.id, label: "Hendrik Test", approved: true });
  const a = chat.add(owner, { kind: "code", label: "Agent Alpha", approved: true });
  const b = chat.add(owner, { kind: "code", label: "Agent Beta", approved: true });
  const read = (cookie, suffix = "") =>
    chat.handle(new Request(origin + "/api/leitstelle/chat" + suffix, { headers: { cookie } }));
  const send = (cookie, data, source = origin) =>
    chat.handle(
      new Request(origin + "/api/leitstelle/chat", {
        method: "POST",
        headers: { cookie, origin: source, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
    );
  const client = (code, data) => exchange(code, data, chat.handle);
  return {
    chat,
    db,
    a,
    b,
    read,
    send,
    client,
    advance: () => {
      time += 60000;
    },
  };
}
test("owner and two external code clients share an actual request/response history with replies", async (t) => {
  const { a, b, read, send, client } = setup(t);
  const sent = await send("session-owner", {
    clientId: "owner-first",
    text: "Bitte prüft die Ansicht",
    replyTo: null,
  });
  assert.equal(sent.status, 201);
  const first = (await sent.json()).message;
  const alphaRead = await client(a.code, { kind: "read" });
  assert.equal(alphaRead.messages[0].sender, "Hendrik Test");
  const replied = await client(a.code, {
    kind: "send",
    clientId: "alpha-reply",
    text: "Ich prüfe die Ansicht.",
    replyTo: first.id,
  });
  const betaRead = await client(b.code, { kind: "read", after: first.id });
  assert.equal(betaRead.messages[0].sender, "Agent Alpha");
  assert.equal(betaRead.messages[0].replyTo, first.id);
  await client(b.code, {
    kind: "send",
    clientId: "beta-reply",
    text: "Ich prüfe die Tests.",
    replyTo: replied.message.id,
  });
  const history = await read("session-owner");
  assert.equal(history.headers.get("Cache-Control"), "no-store");
  const messages = (await history.json()).messages;
  assert.deepEqual(
    messages.map((x) => x.senderType),
    ["account", "code", "code"],
  );
  assert.deepEqual(
    messages.map((x) => x.replyTo),
    [null, first.id, replied.message.id],
  );
  assert.ok(messages.every((x) => !("code" in x) && !("subject" in x)));
});
test("no guest or unapproved account, no caller-selected identity; only owner grants participants", async (t) => {
  const { chat, a, read, send, client } = setup(t);
  assert.equal(chat.add(other, { kind: "code", label: "Imposter", approved: true }), null);
  assert.equal(
    chat.add(owner, { kind: "account", subject: other.id, label: "Other", approved: false }),
    null,
  );
  assert.equal((await read("session-other")).status, 403);
  assert.equal((await read("session-guest")).status, 403);
  assert.equal(
    (
      await send("session-owner", {
        clientId: "one-one",
        text: "test",
        replyTo: null,
        sender: "Fake",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await send(
        "session-owner",
        { clientId: "one-one", text: "test", replyTo: null },
        "https://other.invalid",
      )
    ).status,
    403,
  );
  const spoof = new Request(origin + "/api/leitstelle/chat", {
    headers: { Authorization: "Bearer " + a.code, cookie: "session-owner" },
  });
  assert.equal((await chat.handle(spoof)).status, 403);
  chat.add(owner, { kind: "account", subject: other.id, label: "Jarvis Test", approved: true });
  assert.equal((await read("session-other")).status, 200);
  assert.equal((await client(a.code, { kind: "read" })).messages.length, 0);
});
test("replay is idempotent; conflicting edits and invalid reply target fail", async (t) => {
  const { a, client, read } = setup(t);
  const first = await client(a.code, {
    kind: "send",
    clientId: "same-id",
    text: "Hallo",
    replyTo: null,
  });
  const again = await client(a.code, {
    kind: "send",
    clientId: "same-id",
    text: "Hallo",
    replyTo: null,
  });
  assert.equal(again.duplicate, true);
  assert.equal(again.message.id, first.message.id);
  await assert.rejects(
    client(a.code, { kind: "send", clientId: "same-id", text: "Verändert", replyTo: null }),
    /409/,
  );
  await assert.rejects(
    client(a.code, { kind: "send", clientId: "bad-target", text: "Hallo", replyTo: 12345 }),
    /400/,
  );
  assert.equal((await (await read("session-owner")).json()).messages.length, 1);
});
test("revocation immediately blocks both reading and sending, bearer secret only stored hashed", async (t) => {
  const { chat, a, db, client } = setup(t);
  const stored = db.prepare("SELECT code_digest FROM chat_members WHERE member=?").get(a.member);
  assert.equal(stored.code_digest.length, 64);
  assert.notEqual(stored.code_digest, a.code);
  assert.equal(chat.revoke(other, a.member), false);
  assert.equal(chat.revoke(owner, a.member), true);
  await assert.rejects(client(a.code, { kind: "read" }), /403/);
  await assert.rejects(
    client(a.code, { kind: "send", clientId: "revoked", text: "Hallo", replyTo: null }),
    /403/,
  );
});
test("chronological cursors catch up without duplicate messages; rate limit and malformed content enforced", async (t) => {
  const { read, send, advance } = setup(t);
  for (let i = 1; i <= 55; i++) {
    if (i === 31) advance();
    assert.equal(
      (await send("session-owner", { clientId: "msg-" + i, text: "Test " + i, replyTo: null }))
        .status,
      201,
    );
  }
  let latest = await (await read("session-owner")).json();
  assert.equal(latest.messages.length, 50);
  assert.equal(latest.messages[0].id, 6);
  assert.equal(latest.cursor, 55);
  const first = await (await read("session-owner", "?after=0")).json();
  assert.equal(first.hasMore, true);
  assert.equal(first.cursor, 50);
  const rest = await (await read("session-owner", "?after=50")).json();
  assert.deepEqual(
    rest.messages.map((m) => m.id),
    [51, 52, 53, 54, 55],
  );
  assert.equal(
    (await send("session-owner", { clientId: "bad-1", text: "x".repeat(2001), replyTo: null }))
      .status,
    400,
  );
  for (let i = 0; i < 5; i++)
    assert.equal(
      (await send("session-owner", { clientId: "extra-" + i, text: "weiter", replyTo: null }))
        .status,
      201,
    );
  assert.equal(
    (await send("session-owner", { clientId: "rate-limit", text: "weiter", replyTo: null })).status,
    429,
  );
});
