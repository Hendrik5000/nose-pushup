import { pathToFileURL } from "node:url";

const endpoint = "https://alo-web.lovable.app/api/studio/mail";
const identifier = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;
type MailKind = "progress" | "question" | "preview" | "poll";

export async function exchangeAgentMail(
  options: {
    token: string;
    task: string;
    delivery: string;
    kind: MailKind;
    text?: string;
    preview?: string;
  },
  request: typeof fetch = fetch,
): Promise<{ accepted: true } | { reply: string | null }> {
  const { token, task, delivery, kind, preview, text } = options;
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(token))
    throw new Error("Agentenzugang fehlt oder ist ungültig.");
  if (!identifier.test(task) || !identifier.test(delivery))
    throw new Error("Auftrag oder Zustellkennung ungültig.");
  if (
    !["progress", "question", "preview", "poll"].includes(kind) ||
    (kind === "poll" ? text !== undefined : !text?.trim() || text.length > 400) ||
    (kind === "preview") !== Boolean(preview) ||
    (preview && preview.length > 240)
  ) {
    throw new Error("Nachricht passt nicht zum Nachrichtentyp.");
  }
  const response = await request(endpoint, {
    method: "POST",
    credentials: "omit",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      project: "Hendrik5000/nose-pushup",
      task,
      delivery,
      kind,
      text,
      preview,
    }),
  });
  // Do not leak or act on error responses, follow redirects or print endpoint secrets.
  if (!response.ok)
    throw new Error(`Alo hat die Anfrage nicht angenommen (HTTP ${response.status}).`);
  if (!response.headers.get("content-type")?.startsWith("application/json")) {
    throw new Error("Alo hat keine Postfachantwort geliefert.");
  }
  const payload: unknown = await response.json();
  if (payload === null || typeof payload !== "object") throw new Error("Alo-Antwort ungültig.");
  if (
    kind === "poll" &&
    "reply" in payload &&
    (payload.reply === null ||
      (typeof payload.reply === "string" &&
        payload.reply.length <= 400 &&
        !/[\p{Cc}\p{Cf}]/u.test(payload.reply)))
  )
    return { reply: payload.reply };
  if (kind !== "poll" && "accepted" in payload && payload.accepted === true)
    return { accepted: true };
  throw new Error("Alo-Antwort ungültig.");
}

async function main() {
  const [kind, task, delivery, preview, extra] = process.argv.slice(2);
  if (
    !kind ||
    !task ||
    !delivery ||
    extra ||
    !["progress", "question", "preview", "poll"].includes(kind)
  ) {
    throw new Error(
      "Verwendung: node scripts/alo-agent-mail.ts <progress|question|preview|poll> <auftrag> <zustellung> [vorschau-url]. Nachricht über stdin.",
    );
  }
  const token = process.env.ALO_AGENT_MAIL_TOKEN ?? "";
  let text: string | undefined;
  if (kind !== "poll") {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of process.stdin) {
      const bytes = Buffer.from(part);
      size += bytes.length;
      if (size > 1604) throw new Error("Nachricht zu lang.");
      parts.push(bytes);
    }
    text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)).trim();
  }
  const result = await exchangeAgentMail({
    token,
    task,
    delivery,
    kind: kind as MailKind,
    text,
    preview,
  });
  process.stdout.write(JSON.stringify(result) + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    const message =
      error instanceof Error &&
      /^(Alo|Nachricht|Auftrag|Agentenzugang|Verwendung)/.test(error.message)
        ? error.message
        : "Verbindung zum Alo-Auftragskanal nicht bestätigt.";
    process.stderr.write(message + "\n");
    process.exitCode = 1;
  });
}
