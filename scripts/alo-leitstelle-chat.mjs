import { pathToFileURL } from "node:url";

// Only loopback is supported until the existing isolated draft has an authorized remote endpoint.
export function isolatedEndpoint(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw Error("Isolierte Test-URL fehlt oder ist ungültig");
  }
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.username ||
    url.password ||
    url.pathname !== "/api/leitstelle/chat" ||
    url.search ||
    url.hash ||
    raw !== url.href
  )
    throw Error("Nur der explizite lokale Test-Endpunkt ist freigegeben");
  return url;
}

function validMessage(m) {
  return (
    m &&
    Number.isSafeInteger(m.id) &&
    m.id > 0 &&
    typeof m.member === "string" &&
    typeof m.sender === "string" &&
    ["account", "code"].includes(m.senderType) &&
    typeof m.text === "string" &&
    (m.replyTo === null || (Number.isSafeInteger(m.replyTo) && m.replyTo > 0)) &&
    Number.isSafeInteger(m.created)
  );
}

export async function exchange(code, operation, fetcher = fetch, endpoint) {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(code))
    throw Error("Codezugang fehlt");
  const url = isolatedEndpoint(endpoint);
  const headers = { Authorization: "Bearer " + code };
  let options = {
    method: "GET",
    headers,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  };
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
  if (!response.headers.get("content-type")?.startsWith("application/json"))
    throw Error("Chat-Antwort ungültig");
  let result;
  try {
    result = await response.json();
  } catch {
    throw Error("Chat-Antwort ungültig");
  }
  if (operation.kind === "read") {
    if (
      !Array.isArray(result?.messages) ||
      result.messages.length > 50 ||
      !result.messages.every(validMessage) ||
      !Number.isSafeInteger(result.cursor) ||
      result.cursor < 0 ||
      typeof result.hasMore !== "boolean" ||
      result.messages.some(
        (m, i) =>
          (i > 0 && result.messages[i - 1].id >= m.id) ||
          (operation.after !== undefined && m.id <= operation.after),
      ) ||
      (result.messages.length > 0 && result.cursor !== result.messages.at(-1).id) ||
      (result.messages.length === 0 && (result.hasMore || result.cursor !== (operation.after ?? 0)))
    )
      throw Error("Chat-Antwort ungültig");
    return {
      messages: result.messages.map(publicMessage),
      cursor: result.cursor,
      hasMore: result.hasMore,
    };
  }
  if (
    !validMessage(result?.message) ||
    typeof result.duplicate !== "boolean" ||
    result.message.senderType !== "code" ||
    result.message.text !== operation.text.trim() ||
    result.message.replyTo !== (operation.replyTo ?? null)
  )
    throw Error("Chat-Versand nicht bestätigt");
  return { message: publicMessage(result.message), duplicate: result.duplicate };
}

function publicMessage({ id, member, sender, senderType, text, replyTo, created }) {
  // Explicit field allowlist: never pass unknown response metadata to the caller.
  return { id, member, sender, senderType, text, replyTo, created };
}

async function main() {
  const [action, first, second, ...extra] = process.argv.slice(2);
  if (extra.length) throw Error("Zu viele Argumente");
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
  process.stdout.write(
    JSON.stringify(
      await exchange(code, operation, fetch, process.env.ALO_LEITSTELLE_CHAT_TEST_URL),
    ) + "\n",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    // Do not echo arbitrary transport errors or credential contents.
    const message = error instanceof Error ? error.message : "";
    process.stderr.write(
      (/^(?:Codezugang fehlt|Isolierte Test-URL fehlt oder ist ungültig|Nur der explizite lokale Test-Endpunkt ist freigegeben|Ungültiger Cursor|Unbekannte Aktion|Chat-Anfrage fehlgeschlagen: [1-5][0-9]{2}|Chat-Antwort ungültig|Chat-Versand nicht bestätigt|Zu viele Argumente|Nachricht zu lang|Ungültige Antwort-ID|Nutzung: read \[cursor\] \| send <client-id> \| reply <message-id> <client-id>)$/.test(
        message,
      )
        ? message
        : "Chat-Verbindung fehlgeschlagen") + "\n",
    );
    process.exitCode = 1;
  });
}
