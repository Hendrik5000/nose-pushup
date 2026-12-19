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
type Param = string | number;
type Binding = {
  prepare: (query: string) => {
    bind: (...params: Param[]) => { all: () => Promise<{ results: unknown[] }> };
  };
};
type MailStore = string | Binding;
function config(request?: Request) {
  const runtime = (
    request as
      (Request & { runtime?: { cloudflare?: { env?: { ALO_STUDIO_MAIL?: Binding } } } }) | undefined
  )?.runtime?.cloudflare;
  const owner = process.env.MIRA_GITHUB_ALLOWED_USER_ID;
  const path = runtime ? runtime.env?.ALO_STUDIO_MAIL : process.env.ALO_MAIL_DB;
  if (
    !path ||
    (typeof path === "string" && !isAbsolute(path)) ||
    !owner ||
    (typeof path === "string" && !relative(process.cwd(), resolve(path)).startsWith(".." + sep))
  )
    throw new Rejected(503);
  assertOwner(owner);
  const grants = z
    .array(grant)
    .max(40)
    .parse(JSON.parse(process.env.ALO_MAIL_GRANTS ?? "[]"));
  if (
    new Set(grants.map((g) => g.digest)).size !== grants.length ||
    new Set(grants.map((g) => g.task + "/" + g.agent)).size !== grants.length
  )
    throw new Rejected(503);
  return { owner, path, grants };
}

// A single statement is the consistency boundary for each write, including retries.
type Query = <T>(sql: string, ...args: Param[]) => Promise<T[]>;
async function withStore<T>(
  path: MailStore,
  identity: string | null,
  work: (query: Query) => Promise<T>,
) {
  let local: import("node:sqlite").DatabaseSync | undefined;
  try {
    if (typeof path === "string") {
      const { DatabaseSync } = await import("node:sqlite");
      local = new DatabaseSync(path);
      local.exec(`PRAGMA busy_timeout=2000;
 CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,owner TEXT,task TEXT,agent TEXT,delivery TEXT,kind TEXT,body TEXT,link TEXT,reply TEXT,created INTEGER,UNIQUE(owner,task,agent,delivery));
 CREATE TABLE IF NOT EXISTS limits(identity TEXT PRIMARY KEY,minute INTEGER,n INTEGER);`);
    }
    const query: Query = async <R>(sql: string, ...args: Param[]) => {
      if (typeof path === "string") return local!.prepare(sql).all(...args) as R[];
      return (
        await path
          .prepare(sql)
          .bind(...args)
          .all()
      ).results as R[];
    };
    if (identity) {
      const [count] = await query<{ n: number }>(
        "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(identity) DO UPDATE SET n=CASE WHEN minute=excluded.minute THEN n+1 ELSE 1 END,minute=excluded.minute RETURNING n",
        identity,
        Math.floor(Date.now() / 60000),
      );
      if (!count || count.n > 30) throw new Rejected(429);
    }
    return await work(query);
  } finally {
    local?.close();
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
    const { owner, path, grants } = config(request);
    const bearer = request.headers
      .get("authorization")
      ?.match(/^Bearer ([A-Za-z0-9_-]{43,128})$/)?.[1];
    if (!bearer) return respond(401);
    const digest = createHash("sha256").update(bearer).digest("hex");
    const access = grants.find((g) => g.digest === digest);
    if (!access) return respond(403);
    await withStore(path, digest, async () => undefined);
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
    const current = config(request);
    if (
      current.owner !== owner ||
      current.path !== path ||
      !current.grants.some(
        (g) => g.digest === digest && g.agent === access.agent && g.task === access.task,
      )
    )
      return respond(403);
    return await withStore(path, null, async (query) => {
      const key = [owner, access.task, access.agent, incoming.delivery];
      const lookup = async () =>
        (
          await query<Row>(
            "SELECT * FROM notes WHERE owner=? AND task=? AND agent=? AND delivery=?",
            ...key,
          )
        )[0];
      if (incoming.kind === "poll") {
        const existing = await lookup();
        return existing ? respond(200, { reply: existing.reply }) : respond(404);
      }
      if ((incoming.kind === "preview") !== (incoming.preview !== undefined)) return respond(400);
      const link = incoming.preview ? previewLink(incoming.preview) : "";
      if (incoming.kind === "preview" && !link) return respond(400);
      const inserted = await query(
        "INSERT INTO notes(owner,task,agent,delivery,kind,body,link,created) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner,task,agent,delivery) DO NOTHING RETURNING id",
        ...key,
        incoming.kind,
        incoming.text,
        link,
        Date.now(),
      );
      if (inserted.length) return respond(201, { accepted: true });
      const existing = await lookup();
      return existing?.kind === incoming.kind &&
        existing.body === incoming.text &&
        existing.link === link
        ? respond(200, { accepted: true, duplicate: true })
        : respond(409);
    });
  } catch (e) {
    return respond(e instanceof Rejected ? e.status : 400);
  }
}

function allowed(grants: Grant[], row: Row) {
  return grants.some((g) => g.agent === row.agent && g.task === row.task);
}
export async function ownerMail(userId: string, input: unknown, request?: Request) {
  assertOwner(userId);
  const { path, owner, grants } = config(request);
  return withStore(path, owner, async (query) => {
    const action = input === null ? null : approval.parse(input);
    if (action) {
      const [row] = await query<Row>(
        "SELECT * FROM notes WHERE id=? AND owner=?",
        action.id,
        owner,
      );
      if (!row || !allowed(grants, row) || row.kind !== "question") throw new Rejected(403);
      const updated = await query(
        "UPDATE notes SET reply=? WHERE id=? AND owner=? AND (reply IS NULL OR reply=?) RETURNING id",
        action.reply,
        action.id,
        owner,
        action.reply,
      );
      if (!updated.length) throw new Rejected(409);
    }
    if (!grants.length) return [];
    const filter = grants.map(() => "(task=? AND agent=?)").join(" OR ");
    const rows = await query<Row>(
      "SELECT id,task,agent,delivery,kind,body,link,reply,created FROM notes WHERE owner=? AND (" +
        filter +
        ") ORDER BY (kind='question' AND reply IS NULL) DESC, id DESC LIMIT 100",
      owner,
      ...grants.flatMap((g) => [g.task, g.agent]),
    );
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
