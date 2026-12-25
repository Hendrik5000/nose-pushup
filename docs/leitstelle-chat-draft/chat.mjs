// Isolated private-room reference implementation. No production route or migration.
import { createHash, randomBytes, randomUUID } from "node:crypto";

const key = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const digest = (code) => createHash("sha256").update(code).digest("hex");
const cleanLabel = (label) =>
  typeof label === "string" &&
  label.trim().length > 0 &&
  label.trim().length <= 48 &&
  !/[\p{Cc}\p{Cf}]/u.test(label);
const cleanText = (text) =>
  typeof text === "string" &&
  text.trim().length > 0 &&
  text.length <= 2000 &&
  !/[\p{Cf}\p{Cc}]/u.test(text.replace(/[\n\t]/g, "")) &&
  !/\b(?:bearer|password|passwort|api[_ -]?key|secret|token)\s*[:=]\s*\S+/iu.test(text) &&
  !/[A-Za-z0-9_-]{43,}/u.test(text);
const denied = () => ({ status: 403, body: { error: "Kein Chat-Zugriff" } });
const bad = () => ({ status: 400, body: { error: "Ungültige Eingabe" } });
const exact = (obj, fields) =>
  obj &&
  typeof obj === "object" &&
  !Array.isArray(obj) &&
  Object.keys(obj).sort().join(",") === [...fields].sort().join(",");

export function createChat(db, { ownerId, verifyAccount, appOrigin, now = Date.now }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS chat_members (
      member TEXT PRIMARY KEY, label TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('account','code')),
      subject TEXT UNIQUE, code_digest TEXT UNIQUE, active INTEGER NOT NULL CHECK(active IN (0,1))
    );
    CREATE TABLE IF NOT EXISTS chat_messages (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, member TEXT NOT NULL REFERENCES chat_members(member),
      sender TEXT NOT NULL, kind TEXT NOT NULL, client_id TEXT NOT NULL,
      body TEXT NOT NULL, reply_to INTEGER REFERENCES chat_messages(seq), created INTEGER NOT NULL,
      UNIQUE(member, client_id)
    );
    CREATE TABLE IF NOT EXISTS chat_limits (member TEXT PRIMARY KEY, minute INTEGER NOT NULL, n INTEGER NOT NULL);
  `);
  const isOwner = (identity) => identity?.id === ownerId && identity?.isAnonymous === false;
  function add(owner, input) {
    if (!isOwner(owner) || !cleanLabel(input?.label) || input.approved !== true) return null;
    const member = randomUUID();
    if (
      input.kind === "account" &&
      exact(input, ["kind", "subject", "label", "approved"]) &&
      typeof input.subject === "string" &&
      uuid.test(input.subject)
    ) {
      const row = db
        .prepare(
          `
        INSERT INTO chat_members(member,label,kind,subject,active) VALUES(?,?,'account',?,1)
        ON CONFLICT(subject) DO NOTHING RETURNING member
      `,
        )
        .get(member, input.label.trim(), input.subject);
      return row ? { member } : null;
    }
    if (input.kind === "code" && exact(input, ["kind", "label", "approved"])) {
      const code = randomBytes(32).toString("base64url");
      db.prepare(
        "INSERT INTO chat_members(member,label,kind,code_digest,active) VALUES(?,?,'code',?,1)",
      ).run(member, input.label.trim(), digest(code));
      return { member, code }; // One-time delivery to the explicitly authorized owner only.
    }
    return null;
  }
  function revoke(owner, member) {
    if (!isOwner(owner) || !uuid.test(String(member))) return false;
    return Boolean(
      db
        .prepare("UPDATE chat_members SET active=0 WHERE member=? AND active=1 RETURNING member")
        .get(member),
    );
  }
  const memberSelect = "SELECT member,label,kind FROM chat_members WHERE active=1 AND ";
  async function identify(request) {
    const bearer = request.headers.get("authorization");
    if (bearer !== null) {
      // Never mix an API code with browser account credentials.
      if (request.headers.has("origin") || request.headers.has("cookie")) return null;
      const code = bearer.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
      return code
        ? db.prepare(memberSelect + "kind='code' AND code_digest=?").get(digest(code))
        : null;
    }
    const identity = await verifyAccount(request);
    if (
      !identity ||
      identity.isAnonymous !== false ||
      typeof identity.id !== "string" ||
      !uuid.test(identity.id)
    )
      return null;
    if (request.method === "POST" && request.headers.get("origin") !== appOrigin) return null;
    return db.prepare(memberSelect + "kind='account' AND subject=?").get(identity.id);
  }
  const exposed = (row) => ({
    id: row.seq,
    sender: row.sender,
    senderType: row.kind,
    member: row.member,
    text: row.body,
    replyTo: row.reply_to,
    created: row.created,
  });
  const reply = (result) =>
    Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
  async function handle(request) {
    try {
      if (!["GET", "POST"].includes(request.method))
        return reply({ status: 405, body: { error: "Methode nicht erlaubt" } });
      const who = await identify(request);
      if (!who) return reply(denied());
      if (request.method === "GET") {
        const url = new URL(request.url);
        if (
          [...url.searchParams.keys()].some((k) => k !== "after") ||
          url.searchParams.getAll("after").length > 1
        )
          return reply(bad());
        const raw = url.searchParams.get("after");
        if (raw !== null && !/^\d{1,15}$/.test(raw)) return reply(bad());
        const rows =
          raw === null
            ? db.prepare("SELECT * FROM chat_messages ORDER BY seq DESC LIMIT 50").all().reverse()
            : db
                .prepare("SELECT * FROM chat_messages WHERE seq>? ORDER BY seq LIMIT 51")
                .all(Number(raw));
        const messages = rows.slice(0, 50).map(exposed);
        return reply({
          status: 200,
          body: {
            messages,
            cursor: messages.at(-1)?.id ?? Number(raw ?? 0),
            hasMore: rows.length > 50,
          },
        });
      }
      if (request.headers.get("content-type") !== "application/json" || !request.body)
        return reply(bad());
      const reader = request.body.getReader();
      const decode = new TextDecoder("utf-8", { fatal: true });
      let size = 0,
        raw = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8192) {
          await reader.cancel();
          return reply({ status: 413, body: { error: "Nachricht zu groß" } });
        }
        raw += decode.decode(value, { stream: true });
      }
      const input = JSON.parse(raw + decode.decode());
      if (
        !exact(input, ["clientId", "text", "replyTo"]) ||
        typeof input.clientId !== "string" ||
        !key.test(input.clientId) ||
        !cleanText(input.text) ||
        !(input.replyTo === null || (Number.isSafeInteger(input.replyTo) && input.replyTo > 0))
      )
        return reply(bad());
      // Revocation can happen during request body read. Recheck in the actual INSERT condition.
      if (!db.prepare(memberSelect + "member=?").get(who.member)) return reply(denied());
      const currentMinute = Math.floor(now() / 60000);
      const count = db
        .prepare(
          `
        INSERT INTO chat_limits VALUES(?,?,1)
        ON CONFLICT(member) DO UPDATE SET n=CASE WHEN minute=excluded.minute THEN n+1 ELSE 1 END, minute=excluded.minute
        RETURNING n
      `,
        )
        .get(who.member, currentMinute);
      if (count.n > 30) return reply({ status: 429, body: { error: "Bitte kurz warten" } });
      if (
        input.replyTo !== null &&
        !db.prepare("SELECT seq FROM chat_messages WHERE seq=?").get(input.replyTo)
      )
        return reply(bad());
      const row = db
        .prepare(
          `
        INSERT INTO chat_messages(member,sender,kind,client_id,body,reply_to,created)
        SELECT member,label,kind,?,?,?,? FROM chat_members WHERE member=? AND active=1
        ON CONFLICT(member,client_id) DO NOTHING RETURNING *
      `,
        )
        .get(input.clientId, input.text.trim(), input.replyTo, now(), who.member);
      if (row) return reply({ status: 201, body: { message: exposed(row) } });
      const existing = db
        .prepare("SELECT * FROM chat_messages WHERE member=? AND client_id=?")
        .get(who.member, input.clientId);
      if (!db.prepare(memberSelect + "member=?").get(who.member)) return reply(denied());
      if (existing?.body === input.text.trim() && existing.reply_to === input.replyTo)
        return reply({ status: 200, body: { message: exposed(existing), duplicate: true } });
      return reply({ status: 409, body: { error: "Nachrichten-ID bereits verwendet" } });
    } catch {
      return reply(bad());
    }
  }
  return { add, revoke, handle };
}
