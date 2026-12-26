import { createHash, randomBytes, randomUUID } from "node:crypto";

// Trusted server code supplies the identity, never a request body.
export type VerifiedAccount = { userId: string; isAnonymous: boolean };
export type ChatParam = string | number | null;
export type ChatQuery = <T>(sql: string, ...args: ChatParam[]) => Promise<T[]>;
type Member = { member: string; label: string; kind: "account" | "code" };
type MessageRow = {
  seq: number;
  member: string;
  sender: string;
  kind: Member["kind"];
  client_id: string;
  body: string;
  reply_to: number | null;
  created: number;
};
export type LeitstelleChatMessage = {
  id: number;
  member: string;
  sender: string;
  senderType: Member["kind"];
  text: string;
  replyTo: number | null;
  created: number;
};
type SendInput = { clientId: string; text: string; replyTo: number | null };
type ReadResult = { ok: true; messages: LeitstelleChatMessage[]; cursor: number; hasMore: boolean };
type SendResult = { ok: true; message: LeitstelleChatMessage; duplicate: boolean };
type Failure = { ok: false; status: 400 | 403 | 409 | 429 };
const deny = (): Failure => ({ ok: false, status: 403 });
const invalid = (): Failure => ({ ok: false, status: 400 });
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const id = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
const hash = (code: string) => createHash("sha256").update(code).digest("hex");
function labelValid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= 48 &&
    !/[\p{Cc}\p{Cf}]/u.test(value)
  );
}
function inputValid(value: unknown): value is SendInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  return (
    Object.keys(data).sort().join(",") === "clientId,replyTo,text" &&
    typeof data.clientId === "string" &&
    id.test(data.clientId) &&
    typeof data.text === "string" &&
    data.text.trim().length > 0 &&
    data.text.length <= 2000 &&
    !/[\p{Cc}\p{Cf}]/u.test(data.text.replace(/[\n\t]/g, "")) &&
    !/\b(?:bearer|password|passwort|api[_ -]?key|secret|token)\s*[:=]\s*\S+/iu.test(data.text) &&
    !/[A-Za-z0-9_-]{43,}/u.test(data.text) &&
    (data.replyTo === null ||
      (typeof data.replyTo === "number" && Number.isSafeInteger(data.replyTo) && data.replyTo > 0))
  );
}
function message(row: MessageRow): LeitstelleChatMessage {
  return {
    id: row.seq,
    member: row.member,
    sender: row.sender,
    senderType: row.kind,
    text: row.body,
    replyTo: row.reply_to,
    created: row.created,
  };
}
const members = "SELECT member,label,kind FROM leitstelle_chat_members WHERE active=1 AND ";
export function createLeitstelleChatService(query: ChatQuery, ownerId: string, now = Date.now) {
  function isOwner(account: VerifiedAccount) {
    return account.isAnonymous === false && uuid.test(account.userId) && account.userId === ownerId;
  }
  async function accountMember(account: VerifiedAccount) {
    if (account.isAnonymous !== false || !uuid.test(account.userId)) return null;
    return (
      (await query<Member>(members + "kind='account' AND subject=?", account.userId))[0] ?? null
    );
  }
  async function codeMember(code: unknown) {
    if (typeof code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code)) return null;
    return (await query<Member>(members + "kind='code' AND code_digest=?", hash(code)))[0] ?? null;
  }
  // Management is separate from room membership. Delegated admins have no authority to issue grants.
  async function grantAccount(
    owner: VerifiedAccount,
    subject: unknown,
    label: unknown,
    approved: unknown,
  ) {
    if (
      !isOwner(owner) ||
      approved !== true ||
      typeof subject !== "string" ||
      !uuid.test(subject) ||
      !labelValid(label)
    )
      return deny();
    const [row] = await query<{ member: string }>(
      `
      INSERT INTO leitstelle_chat_members(member,label,kind,subject,active) VALUES(?,?,'account',?,1)
      ON CONFLICT(subject) DO NOTHING RETURNING member
    `,
      randomUUID(),
      label.trim(),
      subject,
    );
    return row
      ? { ok: true as const, member: row.member }
      : { ok: false as const, status: 409 as const };
  }
  async function grantCode(owner: VerifiedAccount, label: unknown, approved: unknown) {
    if (!isOwner(owner) || approved !== true || !labelValid(label)) return deny();
    const code = randomBytes(32).toString("base64url");
    const [row] = await query<{ member: string }>(
      `
      INSERT INTO leitstelle_chat_members(member,label,kind,code_digest,active) VALUES(?,?,'code',?,1) RETURNING member
    `,
      randomUUID(),
      label.trim(),
      hash(code),
    );
    return row ? { ok: true as const, member: row.member, code } : deny();
  }
  async function revoke(owner: VerifiedAccount, member: unknown, approved: unknown) {
    if (!isOwner(owner) || approved !== true || typeof member !== "string" || !uuid.test(member))
      return deny();
    const [row] = await query<{ member: string }>(
      `
      UPDATE leitstelle_chat_members SET active=0 WHERE member=? AND active=1 RETURNING member
    `,
      member,
    );
    return row ? { ok: true as const } : deny();
  }
  async function listMembers(owner: VerifiedAccount) {
    if (!isOwner(owner)) return deny();
    const rows = await query<Member & { active: number; created: number | null }>(
      "SELECT m.member,m.label,m.kind,m.active,MAX(msg.created) AS created FROM leitstelle_chat_members m LEFT JOIN leitstelle_chat_messages msg ON msg.member=m.member GROUP BY m.member,m.label,m.kind,m.active ORDER BY m.label,m.member",
    );
    // Last committed contribution, not a presence indicator. Never expose account UUIDs or codes.
    return {
      ok: true as const,
      members: rows.map(({ member, label, kind, active, created }) => ({
        member,
        label,
        kind,
        active,
        lastContributionAt:
          typeof created === "number" && Number.isSafeInteger(created) && created >= 0
            ? created
            : null,
      })),
    };
  }
  async function read(who: Member | null, after: unknown): Promise<ReadResult | Failure> {
    if (!who) return deny();
    if (after !== null && (typeof after !== "number" || !Number.isSafeInteger(after) || after < 0))
      return invalid();
    const [active] = await query<Member>(members + "member=?", who.member);
    if (!active) return deny();
    const access = "EXISTS (SELECT 1 FROM leitstelle_chat_members WHERE member=? AND active=1)";
    const rows =
      after === null
        ? (
            await query<MessageRow>(
              "SELECT * FROM leitstelle_chat_messages WHERE " +
                access +
                " ORDER BY seq DESC LIMIT 50",
              who.member,
            )
          ).reverse()
        : await query<MessageRow>(
            "SELECT * FROM leitstelle_chat_messages WHERE " +
              access +
              " AND seq>? ORDER BY seq LIMIT 51",
            who.member,
            after,
          );
    if (!(await query<Member>(members + "member=?", who.member))[0]) return deny();
    const messages = rows.slice(0, 50).map(message);
    return {
      ok: true,
      messages,
      cursor: messages.at(-1)?.id ?? (after as number | null) ?? 0,
      hasMore: rows.length > 50,
    };
  }
  async function send(who: Member | null, input: unknown): Promise<SendResult | Failure> {
    if (!who) return deny();
    if (!inputValid(input)) return invalid();
    if (!(await query<Member>(members + "member=?", who.member))[0]) return deny();
    const [rate] = await query<{ n: number }>(
      `
      INSERT INTO leitstelle_chat_limits VALUES(?,?,1)
      ON CONFLICT(member) DO UPDATE SET n=CASE WHEN minute=excluded.minute THEN n+1 ELSE 1 END,minute=excluded.minute RETURNING n
    `,
      who.member,
      Math.floor(now() / 60000),
    );
    if (!rate || rate.n > 30) return { ok: false, status: 429 };
    if (
      input.replyTo !== null &&
      !(await query("SELECT seq FROM leitstelle_chat_messages WHERE seq=?", input.replyTo))[0]
    )
      return invalid();
    const [record] = await query<MessageRow>(
      `
      INSERT INTO leitstelle_chat_messages(member,sender,kind,client_id,body,reply_to,created)
      SELECT member,label,kind,?,?,?,? FROM leitstelle_chat_members WHERE member=? AND active=1
      ON CONFLICT(member,client_id) DO NOTHING RETURNING *
    `,
      input.clientId,
      input.text.trim(),
      input.replyTo,
      now(),
      who.member,
    );
    if (record) return { ok: true, message: message(record), duplicate: false };
    const [existing] = await query<MessageRow>(
      "SELECT * FROM leitstelle_chat_messages WHERE member=? AND client_id=?",
      who.member,
      input.clientId,
    );
    if (!(await query<Member>(members + "member=?", who.member))[0]) return deny();
    if (existing?.body === input.text.trim() && existing.reply_to === input.replyTo)
      return { ok: true, message: message(existing), duplicate: true };
    return { ok: false, status: 409 };
  }
  return {
    grantAccount,
    grantCode,
    revoke,
    listMembers,
    accountRead: async (account: VerifiedAccount, after: unknown) =>
      read(await accountMember(account), after),
    accountSend: async (account: VerifiedAccount, input: unknown) =>
      send(await accountMember(account), input),
    agentStatus: async (code: unknown) => {
      const who = await codeMember(code);
      if (!who) return deny();
      const [active] = await query<Member>(members + "member=?", who.member);
      if (!active) return deny();
      return {
        ok: true as const,
        identity: { member: active.member, label: active.label, kind: "code" as const },
      };
    },
    agentRead: async (code: unknown, after: unknown) => read(await codeMember(code), after),
    agentSend: async (code: unknown, input: unknown) => send(await codeMember(code), input),
  };
}
