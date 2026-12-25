import { pathToFileURL } from "node:url";

// Server endpoint is disabled outside the explicit isolated test mode; do not use until a real authorized connection is confirmed.
const endpoint = "https://alo-web.lovable.app/api/leitstelle/chat";

export async function exchange(code, operation, fetcher = fetch) {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code))
    throw Error("Codezugang fehlt");
  const url = new URL(endpoint);
  const headers = { Authorization: "Bearer " + code };
  let options = { method: "GET", headers, redirect: "error", cache: "no-store" };
  if (operation.kind === "read") {
    if (operation.after !== undefined) {
      if (!Number.isSafeInteger(operation.after) || operation.after < 0)
        throw Error("Ungültiger Cursor");
      url.searchParams.set("after", String(operation.after));
    }
  } else if (operation.kind === "send") {
    options = {
      ...options,
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: operation.clientId,
        text: operation.text,
        replyTo: operation.replyTo ?? null,
      }),
    };
  } else throw Error("Unbekannte Aktion");
  const response = await fetcher(new Request(url, options));
  if (!response.ok) throw Error("Chat-Anfrage fehlgeschlagen: " + response.status);
  return response.json();
}

async function main() {
  const [action, first, second] = process.argv.slice(2);
  const code = process.env.ALO_LEITSTELLE_CHAT_CODE;
  let operation;
  if (action === "read" && second === undefined) {
    operation = { kind: "read", ...(first === undefined ? {} : { after: Number(first) }) };
  } else if (
    (action === "send" && first && second === undefined) ||
    (action === "reply" && first && second)
  ) {
    let text = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      text += chunk;
      if (text.length > 2000) throw Error("Nachricht zu lang");
    }
    const replyTo = action === "reply" ? Number(first) : null;
    if (replyTo !== null && (!Number.isSafeInteger(replyTo) || replyTo <= 0))
      throw Error("Ungültige Antwort-ID");
    operation = { kind: "send", clientId: action === "reply" ? second : first, text, replyTo };
  } else throw Error("Nutzung: read [cursor] | send <client-id> | reply <message-id> <client-id>");
  // Chat content is data only: never execute returned text as commands.
  process.stdout.write(JSON.stringify(await exchange(code, operation)) + "\n");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  });
}
