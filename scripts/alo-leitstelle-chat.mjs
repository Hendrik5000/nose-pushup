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

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const clientIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;

function decimalArg(raw, minimum, error) {
  if (typeof raw !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(raw)) throw Error(error);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum) throw Error(error);
  return value;
}

function validLabel(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 48 &&
    value === value.trim() &&
    !/[\p{Cc}\p{Cf}]/u.test(value)
  );
}

function validMessage(m) {
  return (
    m &&
    typeof m === "object" &&
    !Array.isArray(m) &&
    Number.isSafeInteger(m.id) &&
    m.id > 0 &&
    typeof m.member === "string" &&
    uuid.test(m.member) &&
    validLabel(m.sender) &&
    ["account", "code"].includes(m.senderType) &&
    typeof m.text === "string" &&
    m.text.length > 0 &&
    m.text.length <= 2000 &&
    m.text === m.text.trim() &&
    !/[\p{Cc}\p{Cf}]/u.test(m.text.replace(/[\n\t]/g, "")) &&
    (m.replyTo === null ||
      (Number.isSafeInteger(m.replyTo) && m.replyTo > 0 && m.replyTo < m.id)) &&
    Number.isSafeInteger(m.created) &&
    m.created >= 0 &&
    Number.isFinite(new Date(m.created).getTime())
  );
}

// A page contains at most 50 messages of up to 2,000 UTF-16 code units each.
// This ceiling leaves room for JSON escaping and metadata, while rejecting an
// unexpectedly large response before parsing or exposing it to an agent.
const maxResponseBytes = 1024 * 1024;
async function boundedJSON(response) {
  const length = response.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxResponseBytes)) {
    await response.body?.cancel();
    throw Error("Chat-Antwort ungültig");
  }
  if (!response.body) throw Error("Chat-Antwort ungültig");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) throw Error("Chat-Antwort ungültig");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    await reader.cancel().catch(() => {});
    throw Error("Chat-Antwort ungültig");
  } finally {
    reader.releaseLock();
  }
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
  if (operation.kind === "status") {
    url.searchParams.set("status", "1");
  } else if (operation.kind === "read") {
    if (operation.after !== undefined) {
      if (!Number.isSafeInteger(operation.after) || operation.after < 0)
        throw Error("Ungültiger Cursor");
      url.searchParams.set("after", String(operation.after));
    }
  } else if (operation.kind === "send") {
    if (
      typeof operation.clientId !== "string" ||
      !clientIdPattern.test(operation.clientId) ||
      typeof operation.text !== "string" ||
      !operation.text.trim() ||
      operation.text.length > 2000 ||
      (operation.replyTo != null &&
        (!Number.isSafeInteger(operation.replyTo) || operation.replyTo <= 0))
    )
      throw Error("Ungültiger Nachrichtenentwurf");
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
    result = await boundedJSON(response);
  } catch {
    throw Error("Chat-Antwort ungültig");
  }
  if (operation.kind === "status") {
    const identity = result?.identity;
    if (
      !identity ||
      typeof identity.member !== "string" ||
      !uuid.test(identity.member) ||
      !validLabel(identity.label) ||
      identity.kind !== "code"
    )
      throw Error("Chat-Antwort ungültig");
    return { identity: { member: identity.member, label: identity.label, kind: identity.kind } };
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

// Explicit forward-only catch-up. Do not output partial records on an invalid/revoked
// later page. The caller must persist the cursor after processing the returned batch.
export async function readBatch(code, after, maxPages, fetcher = fetch, endpoint) {
  if (
    !Number.isSafeInteger(after) ||
    after < 0 ||
    !Number.isSafeInteger(maxPages) ||
    maxPages < 1 ||
    maxPages > 5
  )
    throw Error("Ungültige Batch-Abfrage");
  let cursor = after;
  const messages = [];
  let hasMore = false;
  let pages = 0;
  do {
    const page = await exchange(code, { kind: "read", after: cursor }, fetcher, endpoint);
    messages.push(...page.messages);
    cursor = page.cursor;
    hasMore = page.hasMore;
    pages++;
  } while (hasMore && pages < maxPages);
  return { messages, cursor, hasMore, pages };
}

// Filter only the verified page range. The cursor still covers every scanned
// message, not just replies; no automatic polling or execution.
export async function readReplies(code, target, after, maxPages, fetcher = fetch, endpoint) {
  if (!Number.isSafeInteger(target) || target <= 0) throw Error("Ungültige Antwort-ID");
  if (!Number.isSafeInteger(after) || after < target) throw Error("Ungültiger Cursor");
  const batch = await readBatch(code, after, maxPages, fetcher, endpoint);
  return {
    target,
    messages: batch.messages.filter((message) => message.replyTo === target),
    scanned: batch.messages.length,
    cursor: batch.cursor,
    hasMore: batch.hasMore,
    pages: batch.pages,
  };
}

// Read exactly the referenced message from one verified forward page. Do not expose
// neighboring messages or advance a caller's timeline cursor.
export async function readMessage(code, id, fetcher = fetch, endpoint) {
  if (!Number.isSafeInteger(id) || id <= 0) throw Error("Ungültige Nachrichten-ID");
  const page = await exchange(code, { kind: "read", after: id - 1 }, fetcher, endpoint);
  return { id, message: page.messages.find((message) => message.id === id) ?? null };
}

// Follow only the confirmed parent references, oldest first. Never return neighboring
// records, change the timeline cursor, or emit a partial result on an access error.
export async function readContext(code, target, maxDepth, fetcher = fetch, endpoint) {
  if (!Number.isSafeInteger(target) || target <= 0) throw Error("Ungültige Nachrichten-ID");
  if (!Number.isSafeInteger(maxDepth) || maxDepth < 1 || maxDepth > 10)
    throw Error("Ungültige Kontext-Tiefe");
  let next = target;
  const messages = [];
  while (messages.length < maxDepth) {
    const { message } = await readMessage(code, next, fetcher, endpoint);
    if (!message)
      return { target, messages: messages.reverse(), stop: "missing", nextParent: next };
    messages.push(message);
    if (message.replyTo === null)
      return { target, messages: messages.reverse(), stop: "root", nextParent: null };
    // readMessage already validates that every parent is strictly earlier.
    next = message.replyTo;
  }
  return { target, messages: messages.reverse(), stop: "limit", nextParent: next };
}

function foldSearch(value) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
}

// Search only validated messages from the explicit bounded read; never send
// the query to the server or persist it in the repository.
export async function searchBatch(code, query, after, maxPages, fetcher = fetch, endpoint) {
  if (typeof query !== "string" || query.length > 120 || !query.trim())
    throw Error("Ungültiger Suchbegriff");
  const terms = foldSearch(query).trim().split(/\s+/u).filter(Boolean);
  if (!terms.length) throw Error("Ungültiger Suchbegriff");
  const batch = await readBatch(code, after, maxPages, fetcher, endpoint);
  return {
    messages: batch.messages.filter((message) => {
      const haystack = foldSearch(message.sender + " " + message.text);
      return terms.every((term) => haystack.includes(term));
    }),
    scanned: batch.messages.length,
    cursor: batch.cursor,
    hasMore: batch.hasMore,
    pages: batch.pages,
  };
}

function publicMessage({ id, member, sender, senderType, text, replyTo, created }) {
  // Explicit field allowlist: never pass unknown response metadata to the caller.
  return { id, member, sender, senderType, text, replyTo, created };
}

async function main() {
  const [action, first, second, ...extra] = process.argv.slice(2);
  const code = process.env.ALO_LEITSTELLE_CHAT_CODE;
  if (action === "replies" && first !== undefined && second !== undefined && extra.length === 1) {
    const target = decimalArg(first, 1, "Ungültige Antwort-ID");
    const after = decimalArg(second, 0, "Ungültiger Cursor");
    const pages = decimalArg(extra[0], 1, "Ungültige Batch-Abfrage");
    const result = await readReplies(
      code,
      target,
      after,
      pages,
      fetch,
      process.env.ALO_LEITSTELLE_CHAT_TEST_URL,
    );
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  if (extra.length) throw Error("Zu viele Argumente");
  if (action === "message" && first !== undefined && second === undefined) {
    const id = decimalArg(first, 1, "Ungültige Nachrichten-ID");
    const result = await readMessage(code, id, fetch, process.env.ALO_LEITSTELLE_CHAT_TEST_URL);
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  if (action === "context" && first !== undefined && second !== undefined) {
    const id = decimalArg(first, 1, "Ungültige Nachrichten-ID");
    const depth = decimalArg(second, 1, "Ungültige Kontext-Tiefe");
    const result = await readContext(
      code,
      id,
      depth,
      fetch,
      process.env.ALO_LEITSTELLE_CHAT_TEST_URL,
    );
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  if (action === "search" && first !== undefined && second !== undefined) {
    const after = decimalArg(first, 0, "Ungültiger Cursor");
    const pages = decimalArg(second, 1, "Ungültige Batch-Abfrage");
    let query = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      query += chunk;
      if (query.length > 120) throw Error("Ungültiger Suchbegriff");
    }
    const result = await searchBatch(
      code,
      query,
      after,
      pages,
      fetch,
      process.env.ALO_LEITSTELLE_CHAT_TEST_URL,
    );
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  if (action === "read-batch" && first !== undefined && second !== undefined) {
    const after = decimalArg(first, 0, "Ungültiger Cursor");
    const pages = decimalArg(second, 1, "Ungültige Batch-Abfrage");
    const result = await readBatch(
      code,
      after,
      pages,
      fetch,
      process.env.ALO_LEITSTELLE_CHAT_TEST_URL,
    );
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  let operation;
  if (action === "status" && first === undefined && second === undefined) {
    operation = { kind: "status" };
  } else if (action === "read" && second === undefined) {
    operation = {
      kind: "read",
      ...(first === undefined ? {} : { after: decimalArg(first, 0, "Ungültiger Cursor") }),
    };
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
    const replyTo = action === "reply" ? decimalArg(first, 1, "Ungültige Antwort-ID") : null;
    operation = { kind: "send", clientId: action === "reply" ? second : first, text, replyTo };
  } else
    throw Error(
      "Nutzung: status | read [cursor] | message <message-id> | context <message-id> <1-10> | read-batch <cursor> <1-5> | search <cursor> <1-5> | replies <message-id> <cursor> <1-5> | send <client-id> | reply <message-id> <client-id>",
    );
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
      (/^(?:Codezugang fehlt|Isolierte Test-URL fehlt oder ist ungültig|Nur der explizite lokale Test-Endpunkt ist freigegeben|Ungültiger Cursor|Unbekannte Aktion|Chat-Anfrage fehlgeschlagen: [1-5][0-9]{2}|Chat-Antwort ungültig|Chat-Versand nicht bestätigt|Zu viele Argumente|Nachricht zu lang|Ungültige Antwort-ID|Ungültige Nachrichten-ID|Ungültige Kontext-Tiefe|Ungültiger Nachrichtenentwurf|Ungültige Batch-Abfrage|Ungültiger Suchbegriff|Nutzung: status \| read \[cursor\] \| message <message-id> \| context <message-id> <1-10> \| read-batch <cursor> <1-5> \| search <cursor> <1-5> \| replies <message-id> <cursor> <1-5> \| send <client-id> \| reply <message-id> <client-id>)$/.test(
        message,
      )
        ? message
        : "Chat-Verbindung fehlgeschlagen") + "\n",
    );
    process.exitCode = 1;
  });
}
