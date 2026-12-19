import { createHash } from "node:crypto";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { assertOwner, REPO } from "./mira-github.server";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/);
const grant = z.strictObject({ task: id, agent: id, digest: z.string().regex(/^[a-f0-9]{64}$/) });
const text = z
  .string()
  .trim()
  .min(1)
  .max(400)
  .refine(
    (value) =>
      !/[\p{Cc}\p{Cf}]|:\/\/|@|\b(?:bearer|password|passwort|api[_ -]?key|secret|token)\b|[A-Za-z0-9_-]{28,}/iu.test(
        value,
      ),
  );
const base = { project: z.literal(REPO), task: id, delivery: id };
const message = z.strictObject({
  ...base,
  kind: z.enum(["progress", "question", "preview"]),
  text,
  preview: z.string().max(240).optional(),
});
const poll = z.strictObject({ ...base, kind: z.literal("poll") });
const approval = z.strictObject({
  id: z.number().int().positive(),
  reply: text,
  approved: z.literal(true),
});
type Grant = z.infer<typeof grant>;
type Row = {
  id: number;
  task: string;
  agent: string;
  delivery: string;
  kind: string;
  body: string;
  link: string;
  reply: string | null;
  created: number;
};
class Rejected extends Error {
  constructor(public status: number) {
    super("Auftragsnachricht abgelehnt");
  }
}
function config() {
  const owner = process.env.MIRA_GITHUB_ALLOWED_USER_ID;
  const path = process.env.ALO_MAIL_DB;
  if (
    !path ||
    !isAbsolute(path) ||
    !owner ||
    !relative(process.cwd(), resolve(path)).startsWith(".." + sep)
  )
    throw new Rejected(503);
  assertOwner(owner);
  const grants = z
    .array(grant)
    .max(64)
    .parse(JSON.parse(process.env.ALO_MAIL_GRANTS ?? "[]"));
  if (
    new Set(grants.map((g) => g.digest)).size !== grants.length ||
    new Set(grants.map((g) => g.task + "/" + g.agent)).size !== grants.length
  )
    throw new Rejected(503);
  return { owner, path, grants };
}

async function transaction<T>(
  path: string,
  identity: string | null,
  work: (db: import("node:sqlite").DatabaseSync) => T,
) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(path);
  try {
    db.exec(`PRAGMA busy_timeout=2000;
 CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,owner TEXT,task TEXT,agent TEXT,delivery TEXT,kind TEXT,body TEXT,link TEXT,reply TEXT,created INTEGER,UNIQUE(owner,task,agent,delivery));
 CREATE TABLE IF NOT EXISTS limits(identity TEXT PRIMARY KEY,minute INTEGER,n INTEGER);
 BEGIN IMMEDIATE;`);
    if (identity) {
      const minute = Math.floor(Date.now() / 60000);
      const count = db
        .prepare(
          "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(identity) DO UPDATE SET n=CASE WHEN minute=excluded.minute THEN n+1 ELSE 1 END,minute=excluded.minute RETURNING n",
        )
        .get(identity, minute);
      if (Number(count?.n) > 30) throw new Rejected(429);
      // Count rejected payloads, including conflicts, even if the message transaction fails.
      db.exec("COMMIT; BEGIN IMMEDIATE;");
    }
    const result = work(db);
    db.exec("COMMIT");
    return result;
  } finally {
    db.close();
  }
}

function previewLink(value: string) {
  const url = new URL(value);
  const hosts = (process.env.ALO_PREVIEW_HOSTS ?? "").split(",").map((h) => h.trim());
  if (
    url.protocol !== "https:" ||
    !hosts.includes(url.host) ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/[A-Za-z0-9_/-]*$/.test(url.pathname) ||
    /[A-Za-z0-9_-]{28,}/.test(url.pathname)
  )
    throw new Rejected(400);
  return url.href;
}

export async function agentMail(request: Request) {
  const respond = (status: number, data: unknown = { error: "Nachricht nicht angenommen" }) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  try {
    if (request.method !== "POST" || request.headers.has("origin") || request.headers.has("cookie"))
      return respond(403);
    const { owner, path, grants } = config();
    const bearer = request.headers
      .get("authorization")
      ?.match(/^Bearer ([A-Za-z0-9_-]{43,128})$/)?.[1];
    if (!bearer) return respond(401);
    const digest = createHash("sha256").update(bearer).digest("hex");
    const access = grants.find((g) => g.digest === digest);
    if (!access) return respond(403);
    await transaction(path, digest, () => undefined);
    if (request.headers.get("content-type") !== "application/json" || !request.body)
      return respond(415);
    const reader = request.body.getReader();
    let bytes = 0,
      raw = "";
    const decoder = new TextDecoder("utf-8", { fatal: true });
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 3072) {
        await reader.cancel();
        return respond(413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    const incoming = z
      .discriminatedUnion("kind", [message, poll])
      .parse(JSON.parse(raw + decoder.decode()));
    if (incoming.task !== access.task) return respond(403);
    const current = config();
    if (
      current.owner !== owner ||
      current.path !== path ||
      !current.grants.some(
        (g) => g.digest === digest && g.agent === access.agent && g.task === access.task,
      )
    )
      return respond(403);
    return await transaction(path, null, (db) => {
      const key = [owner, access.task, access.agent, incoming.delivery];
      const existing = db
        .prepare("SELECT * FROM notes WHERE owner=? AND task=? AND agent=? AND delivery=?")
        .get(...key) as Row | undefined;
      if (incoming.kind === "poll")
        return existing ? respond(200, { reply: existing.reply }) : respond(404);
      if ((incoming.kind === "preview") !== (incoming.preview !== undefined)) return respond(400);
      const link = incoming.preview ? previewLink(incoming.preview) : "";
      if (incoming.kind === "preview" && !link) return respond(400);
      if (existing)
        return existing.kind === incoming.kind &&
          existing.body === incoming.text &&
          existing.link === link
          ? respond(200, { accepted: true, duplicate: true })
          : respond(409);
      db.prepare(
        "INSERT INTO notes(owner,task,agent,delivery,kind,body,link,created) VALUES(?,?,?,?,?,?,?,?)",
      ).run(...key, incoming.kind, incoming.text, link, Date.now());
      return respond(201, { accepted: true });
    });
  } catch (e) {
    return respond(e instanceof Rejected ? e.status : 400);
  }
}

function allowed(grants: Grant[], row: Row) {
  return grants.some((g) => g.agent === row.agent && g.task === row.task);
}
export async function ownerMail(userId: string, input: unknown) {
  assertOwner(userId);
  const { path, owner, grants } = config();
  return transaction(path, owner, (db) => {
    const action = input === null ? null : approval.parse(input);
    if (action) {
      const row = db.prepare("SELECT * FROM notes WHERE id=? AND owner=?").get(action.id, owner) as
        Row | undefined;
      if (
        !row ||
        !allowed(grants, row) ||
        row.kind !== "question" ||
        (row.reply !== null && row.reply !== action.reply)
      )
        throw new Rejected(403);
      db.prepare("UPDATE notes SET reply=? WHERE id=? AND owner=? AND reply IS NULL").run(
        action.reply,
        action.id,
        owner,
      );
    }
    const rows = db
      .prepare(
        "SELECT id,task,agent,delivery,kind,body,link,reply,created FROM notes WHERE owner=? ORDER BY (kind='question' AND reply IS NULL) DESC, id DESC LIMIT 100",
      )
      .all(owner) as Row[];
    return rows
      .filter((r) => allowed(grants, r))
      .map((r) => {
        if (r.link)
          try {
            previewLink(r.link);
          } catch {
            return { ...r, link: "" };
          }
        return r;
      });
  });
}
